"use client";

import Link from "next/link";
import type { CSSProperties, FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "../lib/api-client";
import { appConfig } from "../lib/config";
import { mockAttributes, mockClasses, mockProjects } from "../lib/mock-data";
import type { AnnotationClass, ExtractionMethod, Project, ProjectAttribute } from "../lib/types";
import { AppHeader } from "./AppHeader";

const colors = ["#c8ff33", "#5ce1e6", "#ff9b67", "#a996ff", "#ff6d71"];

export function ProjectSettings({ projectId }: { projectId: string }) {
  const [project, setProject] = useState<Project | null>(null);
  const [classes, setClasses] = useState<AnnotationClass[]>([]);
  const [attributes, setAttributes] = useState<ProjectAttribute[]>([]);
  const [className, setClassName] = useState("");
  const [classMethod, setClassMethod] = useState<ExtractionMethod>("recognition");
  const [attributeName, setAttributeName] = useState("");
  const [attributeValues, setAttributeValues] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadDefinitions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (appConfig.useMocks) {
        setProject(mockProjects.find((item) => item.id === projectId) ?? mockProjects[0]);
        setClasses(mockClasses);
        setAttributes(mockAttributes);
      } else {
        const [loadedProject, loadedClasses, loadedAttributes] = await Promise.all([
          api.projects.get(projectId), api.classes.list(projectId), api.attributes.list(projectId),
        ]);
        setProject(loadedProject);
        setClasses(loadedClasses);
        setAttributes(loadedAttributes);
      }
    } catch (requestError) {
      setError(messageOf(requestError));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadDefinitions(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDefinitions]);

  function announce(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2600);
  }

  async function addClass(event: FormEvent) {
    event.preventDefault();
    const name = className.trim();
    if (!name) return;
    setBusyId("new-class");
    try {
      const created = appConfig.useMocks
        ? { id: `local-${Date.now()}`, projectId, name, method: classMethod }
        : await api.classes.create(projectId, { name, method: classMethod });
      setClasses((items) => [...items, created]);
      setClassName("");
      announce("Sınıf backend’e eklendi");
    } catch (requestError) { announce(messageOf(requestError)); }
    finally { setBusyId(null); }
  }

  async function addAttribute(event: FormEvent) {
    event.preventDefault();
    const name = attributeName.trim();
    const values = parseValues(attributeValues);
    if (!name || !values.length) { announce("Özellik adı ve en az bir benzersiz değer gerekli"); return; }
    setBusyId("new-attribute");
    try {
      const created = appConfig.useMocks
        ? { id: `local-${Date.now()}`, projectId, name, values }
        : await api.attributes.create(projectId, { name, values });
      setAttributes((items) => [...items, created]);
      setAttributeName("");
      setAttributeValues("");
      announce("Özellik backend’e eklendi");
    } catch (requestError) { announce(messageOf(requestError)); }
    finally { setBusyId(null); }
  }

  async function updateClass(item: AnnotationClass, name: string, method: ExtractionMethod) {
    setBusyId(item.id);
    try {
      const updated = appConfig.useMocks ? { ...item, name, method } : await api.classes.update(item.id, { name, method });
      setClasses((items) => items.map((current) => current.id === item.id ? updated : current));
      announce("Sınıf güncellendi");
    } catch (requestError) { announce(messageOf(requestError)); }
    finally { setBusyId(null); }
  }

  async function deleteClass(item: AnnotationClass) {
    setBusyId(item.id);
    try {
      if (!appConfig.useMocks) await api.classes.remove(item.id);
      setClasses((items) => items.filter((current) => current.id !== item.id));
      announce("Sınıf silindi");
    } catch (requestError) { announce(messageOf(requestError)); }
    finally { setBusyId(null); }
  }

  async function updateAttribute(item: ProjectAttribute, name: string, values: string[]) {
    if (!values.length) { announce("En az bir özellik değeri gerekli"); return; }
    setBusyId(item.id);
    try {
      const updated = appConfig.useMocks ? { ...item, name, values } : await api.attributes.update(item.id, { name, values });
      setAttributes((items) => items.map((current) => current.id === item.id ? updated : current));
      announce("Özellik güncellendi");
    } catch (requestError) { announce(messageOf(requestError)); }
    finally { setBusyId(null); }
  }

  async function deleteAttribute(item: ProjectAttribute) {
    setBusyId(item.id);
    try {
      if (!appConfig.useMocks) await api.attributes.remove(item.id);
      setAttributes((items) => items.filter((current) => current.id !== item.id));
      announce("Özellik silindi");
    } catch (requestError) { announce(messageOf(requestError)); }
    finally { setBusyId(null); }
  }

  return <div className="settings-page">
    <AppHeader />
    <main className="settings-main">
      <p className="eyebrow">{project?.name ?? "Proje"} · API tanımları</p>
      <h1 className="settings-title">Sade kurallar,<br />tutarlı etiketler.</h1>
      <p className="settings-copy">Sınıflar OCR veya tanıma yöntemini belirler. Özellikler sınıftan bağımsızdır ve backend, girilen değerlerin benzersiz olmasını doğrular.</p>
      <Link className="button primary compact" href={`/projects/${projectId}/annotate`}>← Etiketlemeye dön</Link>

      {error && <div className="connection-card" role="alert"><div><strong>Tanımlar yüklenemedi</strong><p>{error}</p></div><button className="button primary compact" type="button" onClick={() => void loadDefinitions()}>Tekrar dene</button></div>}
      {loading ? <div className="loading-panel" role="status">Sınıflar ve özellikler yükleniyor…</div> : <div className="settings-grid">
        <section className="settings-panel">
          <div className="panel-head"><h2>Sınıflar</h2><span>{classes.length} tanım</span></div>
          <div className="definition-list">{classes.map((item, index) => <ClassDefinition key={item.id} item={item} color={colors[index % colors.length]} disabled={busyId === item.id} onSave={updateClass} onDelete={deleteClass} />)}</div>
          <form className="definition-form" onSubmit={addClass}>
            <input className="text-input" value={className} onChange={(event) => setClassName(event.target.value)} maxLength={255} placeholder="Yeni sınıf adı" aria-label="Yeni sınıf adı" />
            <select className="text-input" value={classMethod} onChange={(event) => setClassMethod(event.target.value as ExtractionMethod)} aria-label="Öğrenme yöntemi"><option value="recognition">Tanıma</option><option value="ocr">OCR</option></select>
            <button className="button acid compact" disabled={busyId === "new-class"} type="submit">Ekle</button>
          </form>
        </section>

        <section className="settings-panel">
          <div className="panel-head"><h2>Özellikler</h2><span>{attributes.length} tanım</span></div>
          <div className="definition-list">{attributes.map((item) => <AttributeDefinition key={item.id} item={item} disabled={busyId === item.id} onSave={updateAttribute} onDelete={deleteAttribute} />)}</div>
          <form className="definition-form attribute-form" onSubmit={addAttribute}>
            <input className="text-input" value={attributeName} onChange={(event) => setAttributeName(event.target.value)} maxLength={255} placeholder="Yeni özellik adı" aria-label="Yeni özellik adı" />
            <input className="text-input" value={attributeValues} onChange={(event) => setAttributeValues(event.target.value)} placeholder="değer-1, değer-2" aria-label="Virgülle ayrılmış özellik değerleri" />
            <button className="button acid compact" disabled={busyId === "new-attribute"} type="submit">Ekle</button>
          </form>
        </section>
      </div>}
    </main>
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}

function ClassDefinition({ item, color, disabled, onSave, onDelete }: { item: AnnotationClass; color: string; disabled: boolean; onSave: (item: AnnotationClass, name: string, method: ExtractionMethod) => Promise<void>; onDelete: (item: AnnotationClass) => Promise<void> }) {
  const [name, setName] = useState(item.name);
  const [method, setMethod] = useState(item.method);
  return <div className="definition-item editable-definition">
    <span className="class-swatch" style={{ "--accent": color, background: color } as CSSProperties} />
    <div className="definition-fields"><input className="inline-input" value={name} onChange={(event) => setName(event.target.value)} aria-label={`${item.name} sınıf adı`} /><select className="inline-input" value={method} onChange={(event) => setMethod(event.target.value as ExtractionMethod)} aria-label={`${item.name} yöntemi`}><option value="recognition">Tanıma</option><option value="ocr">OCR</option></select></div>
    <div className="definition-actions"><button type="button" disabled={disabled || !name.trim()} onClick={() => void onSave(item, name.trim(), method)}>Kaydet</button><button className="danger-link" type="button" disabled={disabled} onClick={() => void onDelete(item)}>Sil</button></div>
  </div>;
}

function AttributeDefinition({ item, disabled, onSave, onDelete }: { item: ProjectAttribute; disabled: boolean; onSave: (item: ProjectAttribute, name: string, values: string[]) => Promise<void>; onDelete: (item: ProjectAttribute) => Promise<void> }) {
  const [name, setName] = useState(item.name);
  const [values, setValues] = useState(item.values.join(", "));
  return <div className="definition-item editable-definition">
    <span className="class-swatch" style={{ "--accent": "#5ce1e6", background: "#5ce1e6" } as CSSProperties} />
    <div className="definition-fields"><input className="inline-input" value={name} onChange={(event) => setName(event.target.value)} aria-label={`${item.name} özellik adı`} /><input className="inline-input" value={values} onChange={(event) => setValues(event.target.value)} aria-label={`${item.name} değerleri`} /></div>
    <div className="definition-actions"><button type="button" disabled={disabled || !name.trim()} onClick={() => void onSave(item, name.trim(), parseValues(values))}>Kaydet</button><button className="danger-link" type="button" disabled={disabled} onClick={() => void onDelete(item)}>Sil</button></div>
  </div>;
}

function parseValues(value: string) {
  return [...new Set(value.split(",").map((item) => item.trim()).filter(Boolean))];
}

function messageOf(error: unknown) { return error instanceof ApiError ? error.message : "Beklenmeyen bir hata oluştu."; }
