"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "../lib/api-client";
import { appConfig } from "../lib/config";
import { mockProjects, mockTrainings } from "../lib/mock-data";
import type { ProjectSummary, TrainingStatus } from "../lib/types";
import { AppHeader } from "./AppHeader";

type Filter = "all" | "active" | "ready";

export function Dashboard() {
  const [projects, setProjects] = useState<ProjectSummary[]>(appConfig.useMocks ? mockProjects : []);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(!appConfig.useMocks);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [busyProject, setBusyProject] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    if (appConfig.useMocks) return;
    setLoading(true);
    setError(null);
    try {
      const baseProjects = await api.projects.list();
      const summaries = await Promise.all(baseProjects.map(async (project) => {
        const [images, trainings] = await Promise.all([
          api.images.list(project.id),
          api.trainings.list(project.id),
        ]);
        const annotatedImages = images.items.filter((image) => image.status === "annotated").length;
        return {
          ...project,
          totalImages: images.total,
          annotatedImages,
          unannotatedImages: images.total - annotatedImages,
          latestTraining: trainings[0],
        } satisfies ProjectSummary;
      }));
      setProjects(summaries);
    } catch (requestError) {
      setError(messageOf(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadProjects(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadProjects]);

  const filteredProjects = useMemo(() => projects.filter((project) => {
    if (filter === "active") return project.totalImages > 0 && project.annotatedImages < project.totalImages;
    if (filter === "ready") return project.totalImages > 0 && project.annotatedImages === project.totalImages;
    return true;
  }), [filter, projects]);

  const totals = projects.reduce((sum, project) => ({
    images: sum.images + project.totalImages,
    annotated: sum.annotated + project.annotatedImages,
  }), { images: 0, annotated: 0 });

  function announce(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2800);
  }

  async function createProject(event: FormEvent) {
    event.preventDefault();
    const name = projectName.trim();
    if (!name) return;
    if (appConfig.useMocks) {
      setProjects((current) => [{ id: `local-${Date.now()}`, name, createdAt: new Date().toISOString(), totalImages: 0, annotatedImages: 0, unannotatedImages: 0 }, ...current]);
    } else {
      try {
        const created = await api.projects.create(name);
        setProjects((current) => [{ ...created, totalImages: 0, annotatedImages: 0, unannotatedImages: 0 }, ...current]);
      } catch (requestError) {
        announce(messageOf(requestError));
        return;
      }
    }
    setProjectName("");
    setCreating(false);
    announce("Proje oluşturuldu");
  }

  async function triggerExport(projectId: string) {
    setBusyProject(projectId);
    try {
      if (!appConfig.useMocks) await api.export(projectId);
      announce("Dışa aktarma kuyruğa alındı");
    } catch (requestError) {
      announce(messageOf(requestError));
    } finally {
      setBusyProject(null);
    }
  }

  async function triggerTraining(projectId: string) {
    setBusyProject(projectId);
    try {
      const training = appConfig.useMocks
        ? { ...mockTrainings[0], id: `local-${Date.now()}`, projectId, status: "queued" as TrainingStatus, createdAt: new Date().toISOString() }
        : await api.trainings.start(projectId);
      setProjects((current) => current.map((project) => project.id === projectId ? { ...project, latestTraining: training } : project));
      announce("Eğitim başlatıldı");
      if (!appConfig.useMocks) {
        window.setTimeout(async () => {
          try {
            const updated = await api.trainings.get(training.id);
            setProjects((current) => current.map((project) => project.id === projectId ? { ...project, latestTraining: updated } : project));
          } catch { /* Sonraki yenilemede durum tekrar alınır. */ }
        }, 900);
      }
    } catch (requestError) {
      announce(messageOf(requestError));
    } finally {
      setBusyProject(null);
    }
  }

  const progress = totals.images ? Math.round((totals.annotated / totals.images) * 100) : 0;

  return <div className="app-shell">
    <AppHeader />
    <main className="dashboard">
      <p className="eyebrow">Etiketleme merkezi · API v0.2</p>
      <div className="hero-row">
        <h1 className="hero-title">Veriyi işaretle.<br /><em>Modeli besle.</em></h1>
        <p className="hero-copy">Envanter ekranlarını teknik ayrıntılara boğulmadan, ekipçe ve tutarlı biçimde etiketleyin. Sınıfı seçin, kutuyu çizin, devam edin.</p>
      </div>

      {error && <section className="connection-card" role="alert">
        <div><strong>Backend bağlantısı kurulamadı</strong><p>{error} API adresi: {appConfig.apiBaseUrl}</p></div>
        <button className="button primary compact" type="button" onClick={() => void loadProjects()}>Tekrar dene</button>
      </section>}

      <section className="stats-grid" aria-label="Genel proje özeti">
        <div className="stat"><span className="stat-label">Proje</span><strong className="stat-value">{projects.length}</strong></div>
        <div className="stat"><span className="stat-label">Toplam görsel</span><strong className="stat-value">{totals.images}</strong></div>
        <div className="stat"><span className="stat-label">Etiketlenen</span><strong className="stat-value">{totals.annotated}</strong></div>
        <div className="stat"><span className="stat-label">Genel ilerleme</span><strong className="stat-value">{progress}%</strong></div>
      </section>

      <section aria-labelledby="projects-title">
        <div className="section-head">
          <div><p className="eyebrow">Çalışma alanları</p><h2 className="section-title" id="projects-title">Projeler</h2></div>
          <div className="filters" aria-label="Proje filtreleri">
            {([['all', 'Tümü'], ['active', 'Devam eden'], ['ready', 'Tamamlanan']] as const).map(([value, label]) => <button key={value} className={`filter-pill ${filter === value ? "active" : ""}`} onClick={() => setFilter(value)} type="button">{label}</button>)}
            <button className="button primary compact" type="button" onClick={() => setCreating((value) => !value)}>＋ Yeni proje</button>
          </div>
        </div>

        {creating && <form className="create-project-form" onSubmit={createProject}>
          <label htmlFor="project-name">Proje adı</label>
          <input id="project-name" className="text-input" value={projectName} onChange={(event) => setProjectName(event.target.value)} maxLength={255} autoFocus placeholder="Örn. Valorant Envanteri" />
          <button className="button acid compact" type="submit">Oluştur</button>
          <button className="button ghost compact" type="button" onClick={() => setCreating(false)}>Vazgeç</button>
        </form>}

        {loading ? <div className="loading-panel" role="status">Projeler backend’den yükleniyor…</div> :
          filteredProjects.length === 0 ? <div className="loading-panel">Bu filtrede proje bulunmuyor.</div> :
          <div className="project-grid">{filteredProjects.map((project, index) => {
            const projectProgress = project.totalImages ? Math.round((project.annotatedImages / project.totalImages) * 100) : 0;
            const trainingLabel = trainingStatusLabel(project.latestTraining?.status);
            return <article className={`project-card ${index === 0 && filter === "all" ? "featured" : ""}`} key={project.id}>
              <div className="card-kicker"><span className="status-dot">{project.totalImages ? `${project.unannotatedImages} görsel bekliyor` : "Görsel bekleniyor"}</span><span>{formatDate(project.createdAt)}</span></div>
              <h3>{project.name}</h3>
              <p>{trainingLabel ? `Son eğitim: ${trainingLabel}` : "Henüz eğitim çalışması yok."}</p>
              <div className="progress-row">
                <div className="progress-meta"><span>{project.annotatedImages} / {project.totalImages} görsel</span><strong>{projectProgress}%</strong></div>
                <div className="progress-track"><div className="progress-bar" style={{ width: `${projectProgress}%` }} /></div>
                <div className="project-actions">
                  <button className="button ghost compact" disabled={busyProject === project.id || !project.totalImages} type="button" onClick={() => void triggerExport(project.id)}>Dışa aktar</button>
                  <button className="button ghost compact" disabled={busyProject === project.id || !project.annotatedImages} type="button" onClick={() => void triggerTraining(project.id)}>Eğitimi başlat</button>
                </div>
                <div className="card-footer"><Link href={`/projects/${project.id}/settings`}>Tanımlar</Link><Link className="card-link" href={`/projects/${project.id}/annotate`}>Etiketlemeyi aç <span aria-hidden="true">→</span></Link></div>
              </div>
            </article>;
          })}</div>}
      </section>
    </main>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}

function messageOf(error: unknown) {
  return error instanceof ApiError ? error.message : "Beklenmeyen bir hata oluştu.";
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "short" }).format(new Date(value));
}

function trainingStatusLabel(status?: TrainingStatus) {
  return status ? ({ queued: "Bekliyor", running: "Devam ediyor", completed: "Tamamlandı", failed: "Başarısız" } as const)[status] : null;
}
