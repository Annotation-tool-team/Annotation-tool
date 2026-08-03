"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import type { Project } from "../lib/types";
import { AppHeader } from "./AppHeader";

type Filter = "all" | "active" | "ready";

export function Dashboard({ initialProjects }: { initialProjects: Project[] }) {
  const [projects, setProjects] = useState(initialProjects);
  const [filter, setFilter] = useState<Filter>("all");
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const filteredProjects = useMemo(() => projects.filter((project) => filter === "active" ? project.inProgressImages > 0 : filter === "ready" ? project.totalImages > 0 && project.annotatedImages === project.totalImages : true), [filter, projects]);
  const totals = projects.reduce((sum, project) => ({ images: sum.images + project.totalImages, annotated: sum.annotated + project.annotatedImages }), { images: 0, annotated: 0 });

  function announce(message: string) { setToast(message); window.setTimeout(() => setToast(null), 2500); }
  function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    setProjects((current) => current.map((project, index) => index === 0 ? { ...project, totalImages: project.totalImages + files.length, lastActivity: "şimdi" } : project));
    announce(`${files.length} görsel kuyruğa eklendi. Backend bağlandığında otomatik yüklenecek.`);
  }

  return <div className="app-shell">
    <AppHeader />
    <main className="dashboard">
      <p className="eyebrow">Etiketleme merkezi · v0.1 temel</p>
      <div className="hero-row"><h1 className="hero-title">Veriyi işaretle.<br /><em>Modeli besle.</em></h1><p className="hero-copy">Envanter ekranlarını teknik ayrıntılara boğulmadan, ekipçe ve tutarlı biçimde etiketleyin. Sınıfı seçin, kutuyu çizin, devam edin.</p></div>
      <section className="stats-grid" aria-label="Genel proje özeti">
        <div className="stat"><span className="stat-label">Aktif proje</span><strong className="stat-value">{projects.length}</strong></div>
        <div className="stat"><span className="stat-label">Toplam görsel</span><strong className="stat-value">{totals.images}<span className="stat-delta">+12 bu hafta</span></strong></div>
        <div className="stat"><span className="stat-label">Etiketlenen</span><strong className="stat-value">{totals.annotated}</strong></div>
        <div className="stat"><span className="stat-label">Genel ilerleme</span><strong className="stat-value">{Math.round((totals.annotated / totals.images) * 100)}%</strong></div>
      </section>
      <section aria-labelledby="projects-title">
        <div className="section-head"><div><p className="eyebrow">Çalışma alanları</p><h2 className="section-title" id="projects-title">Projeler</h2></div><div className="filters" aria-label="Proje filtreleri">
          {([['all','Tümü'],['active','Devam eden'],['ready','Tamamlanan']] as const).map(([value,label]) => <button key={value} className={`filter-pill ${filter === value ? "active" : ""}`} onClick={() => setFilter(value)} type="button">{label}</button>)}
          <input ref={fileRef} hidden multiple accept="image/*" type="file" onChange={(event) => handleFiles(event.target.files)} /><button className="button primary compact" type="button" onClick={() => fileRef.current?.click()}>＋ Görsel ekle</button>
        </div></div>
        <div className="project-grid">{filteredProjects.map((project, index) => {
          const progress = project.totalImages ? Math.round((project.annotatedImages / project.totalImages) * 100) : 0;
          return <article className={`project-card ${index === 0 && filter === "all" ? "featured" : ""}`} key={project.id}>
            <div className="card-kicker"><span className="status-dot">{project.inProgressImages ? "Etiketleme sürüyor" : "Hazır"}</span><span>{project.lastActivity}</span></div><h3>{project.name}</h3><p>{project.description}</p>
            <div className="progress-row"><div className="progress-meta"><span>{project.annotatedImages} / {project.totalImages} görsel</span><strong>{progress}%</strong></div><div className="progress-track"><div className="progress-bar" style={{ width: `${progress}%` }} /></div><div className="card-footer"><span>{project.inProgressImages ? `${project.inProgressImages} görsel devam ediyor` : "Henüz başlanmadı"}</span><Link className="card-link" href={`/projects/${project.id}/annotate`}>Aç <span aria-hidden="true">→</span></Link></div></div>
          </article>;
        })}</div>
      </section>
    </main>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}
