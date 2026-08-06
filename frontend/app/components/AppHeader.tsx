import Link from "next/link";
import { appConfig } from "../lib/config";

export function Brand() {
  return <Link href="/" className="brand" aria-label="Ana sayfaya dön"><span className="brand-mark" aria-hidden="true" /><span>{appConfig.name}<small>{appConfig.description}</small></span></Link>;
}

export function AppHeader() {
  return <header className="topbar"><Brand /><div className="top-actions"><button className="button ghost compact" type="button">Yardım <span aria-hidden="true">↗</span></button><div className="avatar" aria-label="Kullanıcı profili">BK</div></div></header>;
}
