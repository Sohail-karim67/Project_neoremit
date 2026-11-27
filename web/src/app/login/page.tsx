"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Toast } from "@/components/ui/toast";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = await response.json();
    setLoading(false);
    if (!response.ok) {
      setError(data.error ?? "Unable to log in");
      return;
    }
    router.push("/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f9fc] px-4">
      <Card className="w-full max-w-md p-6 sm:p-8">
        <Link href="/" className="mb-8 flex items-center gap-2 font-bold tracking-tight text-slate-900">
          <ArrowLeftRight className="h-7 w-7 text-blue-500" />
          NeoRemit
        </Link>
        <h1 className="text-3xl font-medium tracking-tight text-slate-900">Welcome back</h1>
        <p className="mt-2 text-sm text-slate-500">Sign in to your account.</p>
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <label className="block text-sm font-medium text-slate-700">Email
            <Input className="mt-1.5" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label className="block text-sm font-medium text-slate-700">Password
            <Input className="mt-1.5" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required />
          </label>
          <Button className="w-full" type="submit" disabled={loading}>{loading ? "Signing in..." : "Sign in"}</Button>
        </form>
        <p className="mt-5 text-center text-sm text-slate-500">New to NeoRemit? <Link href="/register" className="font-semibold text-blue-600">Create account</Link></p>
      </Card>
      <Toast message={error} tone="error" onClose={() => setError("")} />
    </main>
  );
}
