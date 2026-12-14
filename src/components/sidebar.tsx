
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  ChartNoAxesCombined,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
  Video,
  X,
  FileText,
} from "lucide-react";

const studentLinks = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/courses", label: "My Courses", icon: BookOpen },
  { href: "/assignments", label: "Assignments", icon: ClipboardList },
  { href: "/performance", label: "Performance", icon: ChartNoAxesCombined },
];

const adminLinks = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/courses", label: "Manage Courses", icon: BookOpen },
  { href: "/admin/materials", label: "Manage Materials", icon: Video },
  { href: "/admin/questions", label: "Question Bank", icon: ClipboardList },
  { href: "/admin/assignments", label: "Assignments", icon: FileText },
  { href: "/admin/students", label: "Students", icon: Users },
];

export function Sidebar({
  open,
  onClose,
  role = "student",
}: {
  open: boolean;
  onClose: () => void;
  role?: "student" | "admin";
}) {
  const path = usePathname();
  const links = role === "admin" ? adminLinks : studentLinks;

  return (
    <>
      {open && (
        <button
          className="sidebar-scrim"
          aria-label="Close menu"
          onClick={onClose}
        />
      )}

      <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark">
            <GraduationCap size={20} />
          </div>

          <span>G-Learn</span>

          <button
            className="icon-button mobile-close"
            onClick={onClose}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="nav-caption">
          {role === "admin" ? "ADMIN / TEACHER WORKSPACE" : "LEARNING SPACE"}
        </div>

        <nav className="nav-list">
          {links.map(({ href, label, icon: Icon }) => {
            const active =
              path === href || path.startsWith(`${href}/`);

            return (
              <Link
                key={href}
                href={href}
                onClick={onClose}
                className={`nav-link ${active ? "active" : ""}`}
              >
                <Icon size={18} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          {role === "student" && (
            <div className="sidebar-promo">
              <div className="promo-icon">
                <ShieldCheck size={19} />
              </div>

              <strong>Keep your streak!</strong>
              <p>Small steps every day make a big difference.</p>
              <span className="streak-pill">3 day streak ✦</span>
            </div>
          )}

          <Link href="/settings" className="nav-link" onClick={onClose}>
            <Settings size={18} />
            <span>Settings</span>
          </Link>

          <Link href="/login" className="nav-link" onClick={onClose}>
            <LogOut size={18} />
            <span>Log out</span>
          </Link>

          <div className="sidebar-foot">© 2026 G-Learn</div>
        </div>
      </aside>
    </>
  );
}
