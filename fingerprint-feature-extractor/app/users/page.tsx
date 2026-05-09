"use client";

import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, Users, Plus, Trash2, Loader2, ShieldCheck, AlertCircle, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { NavHeader } from "@/components/fingerprint/nav-header";
import { Footer } from "@/components/fingerprint/footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SystemUser {
  id:         string;
  username:   string;
  role:       string;
  created_at: string;
}

const ROLES = ["first_responder", "nurse", "admin"] as const;
type Role = typeof ROLES[number];

const ROLE_LABELS: Record<Role, string> = {
  first_responder: "First Responder",
  nurse:           "Nurse",
  admin:           "Administrator",
};

const ROLE_COLORS: Record<Role, string> = {
  admin:           "bg-purple-500/15 text-purple-500 border-purple-500/30",
  nurse:           "bg-blue-500/15 text-blue-500 border-blue-500/30",
  first_responder: "bg-orange-500/15 text-orange-500 border-orange-500/30",
};

const ROLE_DESC: Record<Role, string> = {
  first_responder: "Can identify patients and view medical records",
  nurse:           "Can verify fingerprints + first responder access",
  admin:           "Full access including enrollment and user management",
};

export default function UsersPage() {
  const [users, setUsers]         = useState<SystemUser[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);

  // Create form
  const [username, setUsername]   = useState("");
  const [password, setPassword]   = useState("");
  const [role, setRole]           = useState<Role>("first_responder");
  const [showPw, setShowPw]       = useState(false);
  const [creating, setCreating]   = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  // Delete state
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/users");
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Failed to load users");
        return;
      }
      const data = await res.json();
      setUsers(data.users ?? []);
    } catch {
      setError("Cannot connect to the server.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) return;
    setCreating(true);
    setCreateError(null);
    setCreateSuccess(null);
    try {
      const res = await fetch("/api/auth/users", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ username: username.trim(), password, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateError(data.error || "Failed to create user");
        return;
      }
      setCreateSuccess(`Account created for "${data.username}" (${ROLE_LABELS[data.role as Role] ?? data.role})`);
      setUsername("");
      setPassword("");
      setRole("first_responder");
      fetchUsers();
    } catch {
      setCreateError("Cannot connect to the server.");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(user: SystemUser) {
    if (!confirm(`Delete account "${user.username}"? This cannot be undone.`)) return;
    setDeletingId(user.id);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/auth/users/${user.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        setDeleteError(data.error || "Failed to delete user");
        return;
      }
      fetchUsers();
    } catch {
      setDeleteError("Cannot connect to the server.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <NavHeader />

      <main id="main-content" className="flex-1 mx-auto max-w-4xl w-full px-6 py-10">
        <div className="flex flex-col gap-8">

          {/* Page header */}
          <div className="flex flex-col gap-3">
            <Link href="/"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors w-fit">
              <ArrowLeft className="h-4 w-4" />
              Back to Dashboard
            </Link>
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-primary/15 p-3 ring-1 ring-primary/20">
                <Users className="h-7 w-7 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground">User Management</h1>
                <p className="text-sm text-muted-foreground mt-0.5">Create and manage system accounts</p>
              </div>
            </div>
          </div>

          {/* Role reference */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {ROLES.map(r => (
              <Card key={r} className="border-border/60 bg-muted/20">
                <CardContent className="pt-4 pb-4">
                  <Badge variant="outline" className={cn("text-xs mb-2", ROLE_COLORS[r])}>
                    {ROLE_LABELS[r]}
                  </Badge>
                  <p className="text-xs text-muted-foreground">{ROLE_DESC[r]}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Create user form */}
          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Plus className="h-4 w-4" /> Create New Account
              </CardTitle>
              <CardDescription>New users can sign in immediately after creation.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="flex flex-col gap-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="new-username">Username</Label>
                    <Input id="new-username" value={username}
                      onChange={e => setUsername(e.target.value)}
                      placeholder="e.g., nurse1" className="mt-1"
                      autoComplete="off" disabled={creating} />
                  </div>
                  <div>
                    <Label htmlFor="new-password">Password</Label>
                    <div className="relative mt-1">
                      <Input id="new-password" type={showPw ? "text" : "password"}
                        value={password} onChange={e => setPassword(e.target.value)}
                        placeholder="••••••••" className="pr-10"
                        autoComplete="new-password" disabled={creating} />
                      <button type="button" onClick={() => setShowPw(v => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                        aria-label={showPw ? "Hide password" : "Show password"}>
                        {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <Label htmlFor="new-role">Role</Label>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {ROLES.map(r => (
                        <button key={r} type="button"
                          onClick={() => setRole(r)}
                          className={cn(
                            "px-3 py-1.5 rounded-lg text-sm font-medium border transition-all",
                            role === r
                              ? cn("ring-2 ring-offset-1 ring-offset-background", ROLE_COLORS[r])
                              : "border-border/60 text-muted-foreground hover:text-foreground hover:bg-muted/60"
                          )}>
                          {ROLE_LABELS[r]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {createError && (
                  <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5">
                    <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                    <p className="text-sm text-destructive">{createError}</p>
                  </div>
                )}
                {createSuccess && (
                  <div className="flex items-start gap-2 rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2.5">
                    <ShieldCheck className="h-4 w-4 text-green-500 mt-0.5 shrink-0" />
                    <p className="text-sm text-green-600 dark:text-green-400">{createSuccess}</p>
                  </div>
                )}

                <div className="flex justify-end">
                  <Button type="submit"
                    disabled={creating || !username.trim() || !password}
                    className="gap-2 min-w-[140px]">
                    {creating
                      ? <><Loader2 className="h-4 w-4 animate-spin" />Creating…</>
                      : <><Plus className="h-4 w-4" />Create Account</>}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* User list */}
          <Card className="border-border/60">
            <CardHeader>
              <CardTitle className="text-base">System Accounts</CardTitle>
              <CardDescription>
                {loading ? "Loading…" : `${users.length} account${users.length !== 1 ? "s" : ""}`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 mb-4">
                  <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                  <p className="text-sm text-destructive">{error}</p>
                </div>
              )}
              {deleteError && (
                <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 mb-4">
                  <AlertCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                  <p className="text-sm text-destructive">{deleteError}</p>
                </div>
              )}

              {loading ? (
                <div className="flex items-center justify-center py-10 text-muted-foreground gap-2">
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span className="text-sm">Loading accounts…</span>
                </div>
              ) : users.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-8">No accounts found.</p>
              ) : (
                <div className="flex flex-col divide-y divide-border/40">
                  {users.map(user => (
                    <div key={user.id}
                      className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="rounded-full bg-muted p-2 shrink-0">
                          <Users className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">{user.username}</p>
                          <p className="text-xs text-muted-foreground font-mono">
                            ID: {user.id} · {new Date(user.created_at).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <Badge variant="outline"
                          className={cn("text-xs", ROLE_COLORS[user.role as Role] ?? "")}>
                          {ROLE_LABELS[user.role as Role] ?? user.role}
                        </Badge>
                        <Button variant="ghost" size="sm"
                          onClick={() => handleDelete(user)}
                          disabled={deletingId === user.id}
                          className="text-muted-foreground hover:text-destructive hover:bg-destructive/10 h-8 w-8 p-0"
                          aria-label={`Delete ${user.username}`}>
                          {deletingId === user.id
                            ? <Loader2 className="h-4 w-4 animate-spin" />
                            : <Trash2 className="h-4 w-4" />}
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

        </div>
      </main>

      <Footer />
    </div>
  );
}
