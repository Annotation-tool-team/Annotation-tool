"use client";

import Link from "next/link";
import { PointerEvent as ReactPointerEvent, useEffect, useMemo, useState } from "react";
import type { Annotation, AnnotationClass, BBox, DatasetImage, Project, ProjectAttribute } from "../lib/types";
import { Brand } from "./AppHeader";

type DrawPoint = { x: number; y: number };
const inventoryNames = ["Ion Phantom", "Prime Vandal", "Gaia's Vengeance", "Reaver Sheriff", "Sovereign Ghost", "RGX Blade", "Araxys Operator", "Spectrum Classic"];

export function AnnotationWorkspace({ project, initialImages, initialAnnotations, classes, attributes }: { project: Project; initialImages: DatasetImage[]; initialAnnotations: Annotation[]; classes: AnnotationClass[]; attributes: ProjectAttribute[] }) {
  const [images] = useState(initialImages); const [imageIndex, setImageIndex] = useState(0);
  const [annotations, setAnnotations] = useState(initialAnnotations); const [selectedId, setSelectedId] = useState<string | null>(initialAnnotations[1]?.id ?? null);
  const [activeClassId, setActiveClassId] = useState(classes[0]?.id ?? ""); const [drawStart, setDrawStart] = useState<DrawPoint | null>(null); const [drawCurrent, setDrawCurrent] = useState<DrawPoint | null>(null); const [toast, setToast] = useState<string | null>(null);
  const currentImage = images[imageIndex]; const currentAnnotations = annotations.filter((item) => item.imageId === currentImage.id); const selected = annotations.find((item) => item.id === selectedId) ?? null; const selectedClass = classes.find((item) => item.id === selected?.classId);
  const previewBox = useMemo(() => drawStart && drawCurrent ? normalizeBox(drawStart, drawCurrent) : null, [drawStart, drawCurrent]);

  function pointFromEvent(event: ReactPointerEvent<HTMLDivElement>): DrawPoint { const rect = event.currentTarget.getBoundingClientRect(); return { x: clamp(((event.clientX - rect.left) / rect.width) * 100, 0, 100), y: clamp(((event.clientY - rect.top) / rect.height) * 100, 0, 100) }; }
  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) { if (event.button !== 0 || event.target !== event.currentTarget) return; event.currentTarget.setPointerCapture(event.pointerId); const point = pointFromEvent(event); setSelectedId(null); setDrawStart(point); setDrawCurrent(point); }
  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) { if (drawStart) setDrawCurrent(pointFromEvent(event)); }
  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drawStart) return; const box = normalizeBox(drawStart, pointFromEvent(event)); setDrawStart(null); setDrawCurrent(null); if (box.width < 1 || box.height < 1) return;
    const annotation: Annotation = { id: `local-${Date.now()}`, imageId: currentImage.id, classId: activeClassId, bbox: box, attributes: [] };
    setAnnotations((items) => [...items, annotation]); setSelectedId(annotation.id);
  }
  function updateSelected(patch: Partial<Annotation>) { if (selectedId) setAnnotations((items) => items.map((item) => item.id === selectedId ? { ...item, ...patch } : item)); }
  function updateAttribute(attributeId: string, value: string) { if (!selected) return; updateSelected({ attributes: [...selected.attributes.filter((item) => item.attributeId !== attributeId), { attributeId, value }] }); }
  function removeSelected() { if (!selectedId) return; setAnnotations((items) => items.filter((item) => item.id !== selectedId)); setSelectedId(null); showToast("Etiket silindi"); }
  function showToast(message: string) { setToast(message); window.setTimeout(() => setToast(null), 2200); }
  function goToImage(next: number) { setImageIndex(clamp(next, 0, images.length - 1)); setSelectedId(null); }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) { setAnnotations((items) => items.filter((item) => item.id !== selectedId)); setSelectedId(null); }
      if (event.key === "ArrowRight") { setImageIndex((value) => clamp(value + 1, 0, images.length - 1)); setSelectedId(null); }
      if (event.key === "ArrowLeft") { setImageIndex((value) => clamp(value - 1, 0, images.length - 1)); setSelectedId(null); }
      if (event.key.toLowerCase() === "s" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); showToast("Değişiklikler kaydedildi"); }
    }
    window.addEventListener("keydown", onKeyDown); return () => window.removeEventListener("keydown", onKeyDown);
  }, [images.length, selectedId]);

  return <main className="workspace">
    <header className="workspace-header"><div className="crumb"><Brand /><span>›</span><strong>{project.name}</strong></div><div className="workspace-status">{currentImage.filename} · {imageIndex + 1}/{images.length}</div><div className="workspace-actions"><Link className="button ghost compact" href={`/projects/${project.id}/settings`}>Sınıflar</Link><button className="button acid compact" type="button" onClick={() => showToast("Değişiklikler kaydedildi")}>Kaydet <span aria-hidden="true">⌘S</span></button></div></header>
    <div className="workspace-body">
      <aside className="tool-rail" aria-label="Etiketleme araçları"><button className="icon-button active" aria-label="Sınırlayıcı kutu çiz" title="Kutu çiz (B)" type="button">□</button><button className="icon-button" aria-label="Taşı" title="Taşı" type="button">✥</button><button className="icon-button" aria-label="Yakınlaştır" title="Yakınlaştır" type="button">＋</button><div className="rail-spacer" /><button className="icon-button" aria-label="Klavye kısayolları" title="Klavye kısayolları" type="button">?</button></aside>
      <section className="canvas-zone" aria-label="Görsel etiketleme alanı">
        <div className="canvas-toolbar"><span>Durum: <strong style={{ color: "var(--acid)" }}>Devam ediyor</strong></span><div className="zoom-controls"><button className="icon-button" type="button" aria-label="Uzaklaştır">−</button><span>100%</span><button className="icon-button" type="button" aria-label="Yakınlaştır">＋</button></div></div>
        <div className="canvas-stage"><div className="inventory-shot" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} aria-label="Üzerine sınırlayıcı kutu çizilebilen envanter görseli">
          <div className="game-header"><span className="game-title">COLLECTION</span><span className="game-balance">◈ 7,250 &nbsp; · &nbsp; 135</span></div><div className="inventory-grid">{inventoryNames.map((name) => <div className="skin-card" key={name}><span className="skin-tag" /><span className="skin-name">{name}</span></div>)}</div>
          {currentAnnotations.map((annotation) => { const definition = classes.find((item) => item.id === annotation.classId) ?? classes[0]; return <button type="button" key={annotation.id} className={`bbox ${selectedId === annotation.id ? "selected" : ""}`} style={{ left: `${annotation.bbox.x}%`, top: `${annotation.bbox.y}%`, width: `${annotation.bbox.width}%`, height: `${annotation.bbox.height}%`, "--box-color": definition.color } as React.CSSProperties} onPointerDown={(event) => { event.stopPropagation(); setSelectedId(annotation.id); setActiveClassId(annotation.classId); }} aria-label={`${definition.name} etiketi`}><span className="bbox-label">{definition.name}</span>{selectedId === annotation.id && <span className="bbox-handle" />}</button>; })}
          {previewBox && <div className="draw-preview" style={{ left: `${previewBox.x}%`, top: `${previewBox.y}%`, width: `${previewBox.width}%`, height: `${previewBox.height}%` }} />}
        </div></div>
        <div className="image-strip" aria-label="Veri kümesi görselleri"><button className="icon-button" aria-label="Önceki görsel" disabled={imageIndex === 0} onClick={() => goToImage(imageIndex - 1)} type="button">←</button>{images.map((image,index) => <button key={image.id} className={`thumb ${imageIndex === index ? "active" : ""}`} data-index={index + 1} aria-label={`${index + 1}. görsel`} onClick={() => goToImage(index)} type="button" />)}<span className="strip-count">{currentAnnotations.length} etiket</span><button className="icon-button" aria-label="Sonraki görsel" disabled={imageIndex === images.length - 1} onClick={() => goToImage(imageIndex + 1)} type="button">→</button></div>
      </section>
      <aside className="inspector" aria-label="Etiket özellikleri"><div className="inspector-head"><p>Denetleyici</p><h2>{selected ? selectedClass?.name : "Etiket seçilmedi"}</h2></div>{selected ? <>
        <div className="inspector-section"><span className="field-label">Sınıf</span><div className="class-options">{classes.map((definition) => <button key={definition.id} className={`class-option ${selected.classId === definition.id ? "active" : ""}`} style={{ "--accent": definition.color } as React.CSSProperties} onClick={() => { setActiveClassId(definition.id); updateSelected({ classId: definition.id }); }} type="button"><span className="class-swatch" /><span>{definition.name}</span><small>{definition.method}</small></button>)}</div></div>
        <div className="inspector-section"><span className="field-label">Özellikler</span>{attributes.map((attribute) => <div className="attribute-group" key={attribute.id}><span className="field-label" style={{ textTransform: "none", letterSpacing: 0 }}>{attribute.name}</span><div className="chip-row">{attribute.values.map((value) => <button className={`choice-chip ${selected.attributes.some((item) => item.attributeId === attribute.id && item.value === value) ? "active" : ""}`} key={value} onClick={() => updateAttribute(attribute.id, value)} type="button">{value}</button>)}</div></div>)}</div>
        <div className="inspector-section"><span className="field-label">Sınırlayıcı kutu · %</span><div className="bbox-values">{Object.entries(selected.bbox).map(([key,value]) => <div className="bbox-value" key={key}><span>{key}</span><strong>{value.toFixed(1)}</strong></div>)}</div></div>
        <div className="inspector-actions"><button className="button acid compact" type="button" onClick={() => showToast("Etiket güncellendi")}>Uygula</button><button className="danger-link" type="button" onClick={removeSelected}>Sil</button></div>
      </> : <div className="empty-inspector">Bir etiketi düzenlemek için kutuya tıklayın veya görsel üzerinde sürükleyerek yeni bir kutu çizin.</div>}</aside>
    </div>{toast && <div className="toast" role="status">{toast}</div>}
  </main>;
}

function clamp(value: number, min: number, max: number) { return Math.min(Math.max(value, min), max); }
function normalizeBox(a: DrawPoint, b: DrawPoint): BBox { return { x: Math.min(a.x,b.x), y: Math.min(a.y,b.y), width: Math.abs(b.x-a.x), height: Math.abs(b.y-a.y) }; }
