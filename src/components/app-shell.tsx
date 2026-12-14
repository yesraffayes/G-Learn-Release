"use client";
import { useState } from "react";
import { Bell, Menu, Search, ChevronDown } from "lucide-react";
import { Sidebar } from "./sidebar";

export function AppShell({ children, title, subtitle, role = "student" }: { children: React.ReactNode; title: string; subtitle?: string; role?: "student" | "admin" }) {
  const [open,setOpen] = useState(false);
  return <div className="app-layout"><Sidebar open={open} onClose={()=>setOpen(false)} role={role}/><main className="main-area">
    <header className="topbar"><button className="icon-button mobile-menu" onClick={()=>setOpen(true)}><Menu size={20}/></button><div className="page-heading"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      <div className="topbar-actions"><label className="search-box"><Search size={16}/><input placeholder="Search anything..." /></label><button className="icon-button notification"><Bell size={19}/><i/></button><button className="profile-chip"><span className="avatar">D</span><span className="profile-name"><b>{role === "admin" ? "Admin G-Learn" : "Diane Nguyen"}</b><small>{role === "admin" ? "Administrator" : "Student account"}</small></span><ChevronDown size={15}/></button></div>
    </header><div className="page-content">{children}</div>
  </main></div>;
}
