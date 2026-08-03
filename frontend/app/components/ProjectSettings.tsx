"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import type { AnnotationClass, Project, ProjectAttribute } from "../lib/types";
import { AppHeader } from "./AppHeader";

export function ProjectSettings({ project, initialClasses, initialAttributes }: { project: Project; initialClasses: AnnotationClass[]; initialAttributes: ProjectAttribute[] }) {
  const [classes, setClasses] = useState(initialClasses); const [attributes, setAttributes] = useState(initialAttributes);
  const [className, setClassName] = useState(""); const [attributeName, setAttributeName] = useState("");
  function addClass(event: FormEvent) { event.preventDefault(); if (!className.trim()) return; setClasses((items) => [...items, { id: `local-${Date.now()}`, projectId: project.id, name: className.trim(), method: "recognition", color: "#c8ff33" }]); setClassName(""); }
  function addAttribute(event: FormEvent) { event.preventDefault(); if (!attributeName.trim()) return; setAttributes((items) => [...items, { id: `local-${Date.now()}`, projectId: project.id, name: attributeName.trim(), values: ["value-1"] }]); setAttributeName(""); }
  return <div className="settings-page"><AppHeader /><main className="settings-main">
    <p className="eyebrow">{project.name} · Proje tanımları</p><h1 className="settings-title">Sade kurallar,<br />tutarlı etiketler.</h1><p className="settings-copy">Sınıflar öğrenme yöntemini tanımlar. Özellikler ise sınıftan bağımsız durumları taşır. Bu ayrım API sözleşmesiyle birebir korunur.</p><Link className="button primary compact" href={`/projects/${project.id}/annotate`}>← Etiketlemeye dön</Link>
    <div className="settings-grid"><section className="settings-panel"><div className="panel-head"><h2>Sınıflar</h2><span>{classes.length} tanım</span></div><div className="definition-list">{classes.map((item) => <div className="definition-item" key={item.id}><span className="class-swatch" style={{ "--accent": item.color, background: item.color } as React.CSSProperties} /><div><strong>{item.name}</strong><small>{item.method === "ocr" ? "Metin tanıma (OCR)" : "Tanıma / sınıflandırma"}</small></div><span className="more">•••</span></div>)}</div><form className="add-form" onSubmit={addClass}><input className="text-input" value={className} onChange={(event) => setClassName(event.target.value)} placeholder="Yeni sınıf adı" aria-label="Yeni sınıf adı" /><button className="button acid compact" type="submit">Ekle</button></form></section>
    <section className="settings-panel"><div className="panel-head"><h2>Özellikler</h2><span>{attributes.length} tanım</span></div><div className="definition-list">{attributes.map((item) => <div className="definition-item" key={item.id}><span className="class-swatch" style={{ "--accent": "#5ce1e6", background: "#5ce1e6" } as React.CSSProperties} /><div><strong>{item.name}</strong><small>{item.values.join(" · ")}</small></div><span className="more">•••</span></div>)}</div><form className="add-form" onSubmit={addAttribute}><input className="text-input" value={attributeName} onChange={(event) => setAttributeName(event.target.value)} placeholder="Yeni özellik adı" aria-label="Yeni özellik adı" /><button className="button acid compact" type="submit">Ekle</button></form></section></div>
  </main></div>;
}
