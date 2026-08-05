"use client";

import Link from "next/link";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiError, resolveImageUrl } from "../lib/api-client";
import { appConfig } from "../lib/config";
import { mockAnnotations, mockAttributes, mockClasses, mockImages, mockProjects } from "../lib/mock-data";
import type { Annotation, AnnotationClass, BBox, DatasetImage, ImageStatus, Project, ProjectAttribute } from "../lib/types";
import { Brand } from "./AppHeader";

type DrawPoint = { x: number; y: number };
type ImageFilter = "all" | Exclude<ImageStatus, "in_progress">;

const inventoryNames = ["Ion Phantom", "Prime Vandal", "Gaia's Vengeance", "Reaver Sheriff", "Sovereign Ghost", "RGX Blade", "Araxys Operator", "Spectrum Classic"];
const classColors = ["#c8ff33", "#5ce1e6", "#ff9b67", "#a996ff", "#ff6d71", "#7be5a6"];

export function AnnotationWorkspace({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [images, setImages] = useState<DatasetImage[]>([]);
  const [imageIndex, setImageIndex] = useState(0);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [classes, setClasses] = useState<AnnotationClass[]>([]);
  const [attributes, setAttributes] = useState<ProjectAttribute[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeClassId, setActiveClassId] = useState("");
  const [dirty, setDirty] = useState(false);
  const [drawStart, setDrawStart] = useState<DrawPoint | null>(null);
  const [drawCurrent, setDrawCurrent] = useState<DrawPoint | null>(null);
  const [filter, setFilter] = useState<ImageFilter>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const currentImage = images[imageIndex];
  const currentAnnotations = currentImage ? annotations.filter((item) => item.imageId === currentImage.id) : [];
  const selected = annotations.find((item) => item.id === selectedId) ?? null;
  const selectedClass = classes.find((item) => item.id === selected?.classId);
  const previewBox = useMemo(() => drawStart && drawCurrent ? normalizeBox(drawStart, drawCurrent) : null, [drawStart, drawCurrent]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  }, []);

  const loadImage = useCallback(async (index: number, available: DatasetImage[]) => {
    const target = available[index];
    if (!target) {
      setAnnotations([]);
      setImageIndex(0);
      return;
    }
    setImageIndex(index);
    setSelectedId(null);
    setDirty(false);
    if (appConfig.useMocks) {
      setAnnotations(mockAnnotations.filter((annotation) => annotation.imageId === target.id));
      return;
    }
    const detail = await api.images.get(target.id);
    setImages((current) => current.map((item) => item.id === detail.id ? detail : item));
    setAnnotations(detail.annotations ?? []);
  }, []);

  const loadWorkspace = useCallback(async (imageFilter: ImageFilter = filter) => {
    setLoading(true);
    setError(null);
    try {
      if (appConfig.useMocks) {
        const mockProject = mockProjects.find((item) => item.id === projectId) ?? mockProjects[0];
        const mockImageList = mockImages
          .map((image) => ({ ...image, projectId: mockProject.id }))
          .filter((image) => imageFilter === "all" || image.status === imageFilter);
        setProject(mockProject);
        setClasses(mockClasses.map((item) => ({ ...item, projectId: mockProject.id })));
        setAttributes(mockAttributes.map((item) => ({ ...item, projectId: mockProject.id })));
        setImages(mockImageList);
        setActiveClassId(mockClasses[0]?.id ?? "");
        await loadImage(0, mockImageList);
        return;
      }

      const [loadedProject, loadedClasses, loadedAttributes, imagePage] = await Promise.all([
        api.projects.get(projectId),
        api.classes.list(projectId),
        api.attributes.list(projectId),
        api.images.list(projectId, imageFilter === "all" ? undefined : imageFilter),
      ]);
      setProject(loadedProject);
      setClasses(loadedClasses);
      setAttributes(loadedAttributes);
      setImages(imagePage.items);
      setActiveClassId((current) => loadedClasses.some((item) => item.id === current) ? current : loadedClasses[0]?.id ?? "");
      await loadImage(0, imagePage.items);
    } catch (requestError) {
      setError(messageOf(requestError));
    } finally {
      setLoading(false);
    }
  }, [filter, loadImage, projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadWorkspace(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadWorkspace]);

  function pointFromEvent(event: ReactPointerEvent<HTMLDivElement>): DrawPoint {
    if (!currentImage) return { x: 0, y: 0 };
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp(((event.clientX - rect.left) / rect.width) * currentImage.width, 0, currentImage.width),
      y: clamp(((event.clientY - rect.top) / rect.height) * currentImage.height, 0, currentImage.height),
    };
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (!currentImage || event.button !== 0) return;
    if (!activeClassId) {
      showToast("Önce proje tanımlarından en az bir sınıf ekleyin");
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    setSelectedId(null);
    setDrawStart(point);
    setDrawCurrent(point);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (drawStart) setDrawCurrent(pointFromEvent(event));
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!drawStart || !currentImage) return;
    const box = roundBox(normalizeBox(drawStart, pointFromEvent(event)));
    setDrawStart(null);
    setDrawCurrent(null);
    if (box.width < 2 || box.height < 2) return;
    const annotation: Annotation = { id: `local-${Date.now()}`, imageId: currentImage.id, classId: activeClassId, bbox: box, attributes: [] };
    setAnnotations((items) => [...items, annotation]);
    setSelectedId(annotation.id);
    setDirty(true);
  }

  function updateSelected(patch: Partial<Annotation>) {
    if (!selectedId) return;
    setAnnotations((items) => items.map((item) => item.id === selectedId ? { ...item, ...patch } : item));
    setDirty(true);
  }

  function updateAttribute(attributeId: string, value: string) {
    if (!selected) return;
    updateSelected({ attributes: [...selected.attributes.filter((item) => item.attributeId !== attributeId), { attributeId, value }] });
  }

  const saveSelected = useCallback(async () => {
    const target = annotations.find((item) => item.id === selectedId);
    if (!target || !dirty) return;
    setSaving(true);
    try {
      if (appConfig.useMocks) {
        setAnnotations((items) => items.map((item) => item.id === target.id ? { ...item, id: item.id.startsWith("local-") ? `mock-${Date.now()}` : item.id } : item));
      } else {
        const payload = { classId: target.classId, bbox: roundBox(target.bbox), attributes: target.attributes };
        const saved = target.id.startsWith("local-")
          ? await api.annotations.create(target.imageId, payload)
          : await api.annotations.update(target.id, payload);
        setAnnotations((items) => items.map((item) => item.id === target.id ? saved : item));
        setSelectedId(saved.id);
      }
      setImages((items) => items.map((image) => image.id === target.imageId ? { ...image, status: "annotated" } : image));
      setDirty(false);
      showToast("Etiket backend’e kaydedildi");
    } catch (requestError) {
      showToast(messageOf(requestError));
    } finally {
      setSaving(false);
    }
  }, [annotations, dirty, selectedId, showToast]);

  const removeSelected = useCallback(async () => {
    const target = annotations.find((item) => item.id === selectedId);
    if (!target) return;
    try {
      if (!appConfig.useMocks && !target.id.startsWith("local-")) await api.annotations.remove(target.id);
      const remaining = annotations.filter((item) => item.id !== target.id);
      setAnnotations(remaining);
      if (!remaining.some((item) => item.imageId === target.imageId)) {
        setImages((items) => items.map((image) => image.id === target.imageId ? { ...image, status: "unannotated" } : image));
      }
      setSelectedId(null);
      setDirty(false);
      showToast("Etiket silindi");
    } catch (requestError) {
      showToast(messageOf(requestError));
    }
  }, [annotations, selectedId, showToast]);

  async function goToImage(next: number) {
    if (dirty) {
      showToast("Önce seçili etiketi kaydedin");
      return;
    }
    try { await loadImage(clamp(next, 0, images.length - 1), images); }
    catch (requestError) { showToast(messageOf(requestError)); }
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    try {
      if (appConfig.useMocks) {
        const added = Array.from(files).map((file, index): DatasetImage => ({ id: `local-image-${Date.now()}-${index}`, projectId, url: URL.createObjectURL(file), width: 1600, height: 900, status: "unannotated" }));
        setImages((items) => [...added, ...items]);
        await loadImage(0, [...added, ...images]);
      } else {
        await api.images.upload(projectId, Array.from(files));
        await loadWorkspace(filter);
      }
      showToast(`${files.length} görsel yüklendi`);
    } catch (requestError) {
      showToast(messageOf(requestError));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function deleteCurrentImage() {
    if (!currentImage) return;
    try {
      if (!appConfig.useMocks) await api.images.remove(currentImage.id);
      const next = images.filter((image) => image.id !== currentImage.id);
      setImages(next);
      await loadImage(Math.min(imageIndex, Math.max(0, next.length - 1)), next);
      showToast("Görsel silindi");
    } catch (requestError) {
      showToast(messageOf(requestError));
    }
  }

  async function changeFilter(nextFilter: ImageFilter) {
    setFilter(nextFilter);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return;
      if ((event.key === "Delete" || event.key === "Backspace") && selectedId) void removeSelected();
      if (event.key === "ArrowRight") void goToImage(imageIndex + 1);
      if (event.key === "ArrowLeft") void goToImage(imageIndex - 1);
      if (event.key.toLowerCase() === "s" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void saveSelected(); }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  if (loading) return <main className="workspace-state"><Brand /><div className="loading-panel" role="status">Çalışma alanı backend’den hazırlanıyor…</div></main>;
  if (error || !project) return <main className="workspace-state"><Brand /><div className="connection-card" role="alert"><div><strong>Çalışma alanı açılamadı</strong><p>{error}</p></div><button className="button acid compact" type="button" onClick={() => void loadWorkspace()}>Tekrar dene</button></div><Link href="/">← Projelere dön</Link></main>;

  return <main className="workspace">
    <header className="workspace-header">
      <div className="crumb"><Brand /><span>›</span><strong>{project.name}</strong></div>
      <div className="workspace-status">{currentImage ? `${fileNameOf(currentImage.url)} · ${imageIndex + 1}/${images.length}` : "Görsel yok"}</div>
      <div className="workspace-actions">
        <input ref={fileRef} hidden multiple accept=".png,.jpg,.jpeg,.webp,.bmp" type="file" onChange={(event) => void uploadFiles(event.target.files)} />
        <button className="button ghost compact" type="button" onClick={() => fileRef.current?.click()}>Görsel yükle</button>
        <Link className="button ghost compact" href={`/projects/${project.id}/settings`}>Tanımlar</Link>
        <button className="button acid compact" disabled={!dirty || saving} type="button" onClick={() => void saveSelected()}>{saving ? "Kaydediliyor…" : "Kaydet"} <span aria-hidden="true">⌘S</span></button>
      </div>
    </header>

    <div className="workspace-body">
      <aside className="tool-rail" aria-label="Etiketleme araçları">
        <button className="icon-button active" aria-label="Sınırlayıcı kutu çiz" title="Kutu çiz" type="button">□</button>
        <div className="rail-spacer" />
        <button className="icon-button danger-icon" aria-label="Görseli sil" disabled={!currentImage} title="Görseli sil" type="button" onClick={() => void deleteCurrentImage()}>×</button>
      </aside>

      <section className="canvas-zone" aria-label="Görsel etiketleme alanı">
        <div className="canvas-toolbar">
          <div className="status-filters">
            {([['all', 'Tümü'], ['unannotated', 'Etiketsiz'], ['annotated', 'Etiketli']] as const).map(([value, label]) => <button key={value} className={`canvas-filter ${filter === value ? "active" : ""}`} type="button" onClick={() => void changeFilter(value)}>{label}</button>)}
          </div>
          <span>{currentImage ? <>Durum: <strong style={{ color: "var(--acid)" }}>{currentImage.status === "annotated" ? "Etiketli" : "Etiketsiz"}</strong></> : "Yükleme bekleniyor"}</span>
        </div>

        <div className="canvas-stage">{currentImage ? <div className="inventory-shot" style={{ aspectRatio: `${currentImage.width} / ${currentImage.height}` }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} aria-label="Üzerine sınırlayıcı kutu çizilebilen envanter görseli">
          {currentImage.url ? <>
            {/* Raw pixels stay unoptimized so canvas and image coordinates remain exact. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="canvas-image" src={resolveImageUrl(currentImage.url)} alt="Etiketlenecek envanter ekranı" />
          </> : <MockInventory />}
          {currentAnnotations.map((annotation) => {
            const definition = classes.find((item) => item.id === annotation.classId);
            const color = colorForClass(definition, classes);
            return <button type="button" key={annotation.id} className={`bbox ${selectedId === annotation.id ? "selected" : ""}`} style={{ left: `${toPercent(annotation.bbox.x, currentImage.width)}%`, top: `${toPercent(annotation.bbox.y, currentImage.height)}%`, width: `${toPercent(annotation.bbox.width, currentImage.width)}%`, height: `${toPercent(annotation.bbox.height, currentImage.height)}%`, "--box-color": color } as CSSProperties} onPointerDown={(event) => { event.stopPropagation(); setSelectedId(annotation.id); setActiveClassId(annotation.classId); setDirty(false); }} aria-label={`${definition?.name ?? "Bilinmeyen sınıf"} etiketi`}><span className="bbox-label">{definition?.name ?? "Bilinmeyen"}</span>{selectedId === annotation.id && <span className="bbox-handle" />}</button>;
          })}
          {previewBox && <div className="draw-preview" style={{ left: `${toPercent(previewBox.x, currentImage.width)}%`, top: `${toPercent(previewBox.y, currentImage.height)}%`, width: `${toPercent(previewBox.width, currentImage.width)}%`, height: `${toPercent(previewBox.height, currentImage.height)}%` }} />}
        </div> : <div className="empty-canvas"><strong>Bu projede görsel yok</strong><p>PNG, JPG, JPEG, WEBP veya BMP dosyalarını yükleyerek başlayın.</p><button className="button acid" type="button" onClick={() => fileRef.current?.click()}>İlk görselleri yükle</button></div>}</div>

        <div className="image-strip" aria-label="Veri kümesi görselleri">
          <button className="icon-button" aria-label="Önceki görsel" disabled={imageIndex === 0} onClick={() => void goToImage(imageIndex - 1)} type="button">←</button>
          {images.map((image, index) => <button key={image.id} className={`thumb ${imageIndex === index ? "active" : ""}`} style={image.url ? { backgroundImage: `url(${resolveImageUrl(image.url)})` } : undefined} data-index={index + 1} aria-label={`${index + 1}. görsel`} onClick={() => void goToImage(index)} type="button" />)}
          <span className="strip-count">{currentAnnotations.length} etiket</span>
          <button className="icon-button" aria-label="Sonraki görsel" disabled={imageIndex === images.length - 1} onClick={() => void goToImage(imageIndex + 1)} type="button">→</button>
        </div>
      </section>

      <aside className="inspector" aria-label="Etiket özellikleri">
        <div className="inspector-head"><p>Denetleyici</p><h2>{selected ? selectedClass?.name ?? "Bilinmeyen sınıf" : "Etiket seçilmedi"}</h2></div>
        {selected ? <>
          <div className="inspector-section"><span className="field-label">Sınıf</span><div className="class-options">{classes.map((definition) => {
            const color = colorForClass(definition, classes);
            return <button key={definition.id} className={`class-option ${selected.classId === definition.id ? "active" : ""}`} style={{ "--accent": color } as CSSProperties} onClick={() => { setActiveClassId(definition.id); updateSelected({ classId: definition.id }); }} type="button"><span className="class-swatch" /><span>{definition.name}</span><small>{definition.method}</small></button>;
          })}</div></div>
          <div className="inspector-section"><span className="field-label">Özellikler</span>{attributes.length ? attributes.map((attribute) => <div className="attribute-group" key={attribute.id}><span className="field-label field-label-plain">{attribute.name}</span><div className="chip-row">{attribute.values.map((value) => <button className={`choice-chip ${selected.attributes.some((item) => item.attributeId === attribute.id && item.value === value) ? "active" : ""}`} key={value} onClick={() => updateAttribute(attribute.id, value)} type="button">{value}</button>)}</div></div>) : <p className="helper-text">Bu projede özellik tanımı yok.</p>}</div>
          <div className="inspector-section"><span className="field-label">Sınırlayıcı kutu · piksel</span><div className="bbox-values">{Object.entries(selected.bbox).map(([key, value]) => <div className="bbox-value" key={key}><span>{key}</span><strong>{value.toFixed(1)}</strong></div>)}</div></div>
          <div className="inspector-actions"><button className="button acid compact" disabled={!dirty || saving} type="button" onClick={() => void saveSelected()}>{selected.id.startsWith("local-") ? "Etiketi oluştur" : "Değişiklikleri uygula"}</button><button className="danger-link" type="button" onClick={() => void removeSelected()}>Sil</button></div>
        </> : <div className="empty-inspector">Bir etiketi düzenlemek için kutuya tıklayın veya görsel üzerinde sürükleyerek yeni bir kutu çizin.</div>}
      </aside>
    </div>
    {toast && <div className="toast" role="status">{toast}</div>}
  </main>;
}

function MockInventory() {
  return <><div className="game-header"><span className="game-title">COLLECTION</span><span className="game-balance">◈ 7,250 · 135</span></div><div className="inventory-grid">{inventoryNames.map((name) => <div className="skin-card" key={name}><span className="skin-tag" /><span className="skin-name">{name}</span></div>)}</div></>;
}

function colorForClass(definition: AnnotationClass | undefined, allClasses: AnnotationClass[]) {
  if (definition?.color) return definition.color;
  const index = Math.max(0, allClasses.findIndex((item) => item.id === definition?.id));
  return classColors[index % classColors.length];
}

function messageOf(error: unknown) { return error instanceof ApiError ? error.message : "Beklenmeyen bir hata oluştu."; }
function fileNameOf(url: string) { return decodeURIComponent(url.split("/").pop() || "görsel"); }
function clamp(value: number, min: number, max: number) { return Math.min(Math.max(value, min), max); }
function toPercent(value: number, dimension: number) { return dimension ? (value / dimension) * 100 : 0; }
function normalizeBox(a: DrawPoint, b: DrawPoint): BBox { return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) }; }
function roundBox(box: BBox): BBox { return { x: Math.round(box.x * 100) / 100, y: Math.round(box.y * 100) / 100, width: Math.round(box.width * 100) / 100, height: Math.round(box.height * 100) / 100 }; }
