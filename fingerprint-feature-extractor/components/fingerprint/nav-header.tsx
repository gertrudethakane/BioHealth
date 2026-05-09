"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Fingerprint, ShieldCheck, Search, LayoutDashboard,
  UserPlus, Users, Menu, X, LogOut, User, ScrollText,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

const ROLE_LABELS: Record<string, string> = {
  admin:           "Admin",
  nurse:           "Nurse",
  first_responder: "Responder",
};

const ROLE_COLORS: Record<string, string> = {
  admin:           "bg-purple-500/15 text-purple-500 border-purple-500/30",
  nurse:           "bg-blue-500/15 text-blue-500 border-blue-500/30",
  first_responder: "bg-orange-500/15 text-orange-500 border-orange-500/30",
};

const allNavItems = [
  { href: "/",           label: "Dashboard", icon: LayoutDashboard, minRole: "first_responder" },
  { href: "/verify",     label: "Verify",    icon: ShieldCheck,     minRole: "nurse" },
  { href: "/identify",   label: "Identify",  icon: Search,          minRole: "first_responder" },
  { href: "/enroll",     label: "Enroll",    icon: UserPlus,        minRole: "admin" },
  { href: "/users",      label: "Users",     icon: Users,           minRole: "admin" },
  { href: "/history",    label: "Audit Log", icon: ScrollText,      minRole: "admin" },
];

const ROLE_RANK: Record<string, number> = { first_responder: 0, nurse: 1, admin: 2 };

export function NavHeader() {
  const pathname    = usePathname();
  const router      = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [username, setUsername]     = useState<string | null>(null);
  const [role, setRole]             = useState<string | null>(null);

  useEffect(() => {
    // Read non-httpOnly cookies set at login
    const get = (name: string) => {
      const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
      return match ? decodeURIComponent(match[1]) : null;
    };
    setUsername(get("biohealth_user"));
    setRole(get("biohealth_role"));
  }, []);

  const navItems = allNavItems.filter(
    item => role === null || ROLE_RANK[role] >= ROLE_RANK[item.minRole]
  );

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/90 backdrop-blur-md">
      <div className="mx-auto max-w-6xl flex items-center justify-between px-6 h-16">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2.5 group" aria-label="BioHealth home">
          <div className="relative rounded-xl bg-primary/15 p-2 ring-1 ring-primary/20 group-hover:bg-primary/25 group-hover:ring-primary/40 transition-all duration-200">
            <Fingerprint className="h-5 w-5 text-primary" />
            <span className="absolute -top-0.5 -right-0.5 flex h-2.5 w-2.5" aria-hidden="true">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-60" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500 ring-2 ring-background" />
            </span>
          </div>
          <span className="font-bold text-lg tracking-tight text-foreground">
            Bio<span className="text-primary">Health</span>
          </span>
        </Link>

        {/* Desktop nav */}
        <nav className="hidden sm:flex items-center gap-1" aria-label="Main navigation">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link key={item.href} href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2 px-3.5 py-2 rounded-lg text-sm font-medium transition-all duration-150",
                  isActive
                    ? "bg-primary/15 text-primary ring-1 ring-primary/25"
                    : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                )}>
                <item.icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* User info + logout */}
        <div className="hidden sm:flex items-center gap-3">
          {username && role && (
            <>
              <div className="flex items-center gap-2 text-sm">
                <User className="h-3.5 w-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">{username}</span>
                <Badge variant="outline" className={cn("text-xs px-1.5 py-0", ROLE_COLORS[role] || "")}>
                  {ROLE_LABELS[role] || role}
                </Badge>
              </div>
              <button onClick={handleLogout}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                aria-label="Sign out">
                <LogOut className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {/* Mobile toggle */}
        <button
          className="sm:hidden flex items-center justify-center h-9 w-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
          onClick={() => setMobileOpen(o => !o)}
          aria-label={mobileOpen ? "Close menu" : "Open menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav">
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile nav panel */}
      {mobileOpen && (
        <div id="mobile-nav"
          className="sm:hidden border-t border-border/60 bg-background/95 backdrop-blur-md px-4 pb-4 pt-2">
          <nav className="flex flex-col gap-1" aria-label="Mobile navigation">
            {navItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link key={item.href} href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary/15 text-primary ring-1 ring-primary/20"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                  )}>
                  <item.icon className="h-4 w-4" aria-hidden="true" />
                  {item.label}
                </Link>
              );
            })}
            {username && (
              <button onClick={handleLogout}
                className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors mt-1">
                <LogOut className="h-4 w-4" />
                Sign Out ({username})
              </button>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
