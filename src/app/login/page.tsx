
"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  GraduationCap,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function Login() {
  const router = useRouter();

  const [role, setRole] = useState("student");
  const [show, setShow] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setLoading(true);
    setError("");

    try {
      const supabase = createClient();

      // Login Supabase Auth.
      const { data, error: loginError } =
        await supabase.auth.signInWithPassword({
          email,
          password,
        });

      if (loginError) throw loginError;

      if (!data.user) {
        throw new Error("User tidak ditemukan.");
      }

      // Ambil role dari profiles.
      const { data: profile, error: profileError } =
        await supabase
          .from("profiles")
          .select("role, full_name")
          .eq("id", data.user.id)
          .single();

      if (profileError || !profile) {
        await supabase.auth.signOut();

        throw new Error(
          "Profil tidak ditemukan. Hubungi administrator."
        );
      }

      // Validasi pilihan role.
      const validRole =
        role === "student"
          ? profile.role === "student"
          : profile.role === "admin" ||
            profile.role === "teacher";

      if (!validRole) {
        await supabase.auth.signOut();

        throw new Error(
          "Akun tidak memiliki akses untuk pilihan role tersebut."
        );
      }

      // Redirect berdasarkan role database.
      if (
        profile.role === "admin" ||
        profile.role === "teacher"
      ) {
        router.replace("/admin/materials");
      } else {
        router.replace("/dashboard");
      }

      router.refresh();

    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat login."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-left">
        <Link href="/" className="brand-row auth-brand">
          <div className="brand-mark">
            <GraduationCap size={20} />
          </div>
          <span>G-Learn</span>
        </Link>

        <div className="auth-message">
          <span className="eyebrow light">
            LEARN WITHOUT LIMITS
          </span>

          <h1>
            Every step forward
            <br />
            starts with <em>learning.</em>
          </h1>

          <p>
            Temukan cara belajar yang lebih terarah,
            fleksibel, dan menyenangkan.
          </p>

          <div className="auth-illustration">
            <div className="auth-book">📚</div>
            <div className="auth-spark">✦</div>
            <div className="auth-orbit" />
          </div>
        </div>

        <small className="auth-copyright">
          © 2026 G-Learn. Learn at your own pace.
        </small>
      </div>

      <div className="auth-right">
        <div className="auth-form-wrap">
          <div className="mobile-auth-logo">
            <div className="brand-mark">
              <GraduationCap size={20} />
            </div>
            <b>G-Learn</b>
          </div>

          <span className="eyebrow">WELCOME BACK</span>

          <h2>Sign in to G-Learn</h2>

          <p className="muted">
            Masuk untuk melanjutkan perjalanan belajarmu.
          </p>

          <div className="role-switch">
            <button
              type="button"
              className={
                role === "student" ? "selected" : ""
              }
              onClick={() => setRole("student")}
            >
              Student
            </button>

            <button
              type="button"
              className={
                role === "admin" ? "selected" : ""
              }
              onClick={() => setRole("admin")}
            >
              Admin / Teacher
            </button>
          </div>

          <form
            className="login-form"
            onSubmit={handleLogin}
          >
            <label>
              Email address

              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>

            <label>
              Password

              <div className="password-input">
                <input
                  type={show ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />

                <button
                  type="button"
                  onClick={() => setShow(!show)}
                >
                  {show ? (
                    <EyeOff size={17} />
                  ) : (
                    <Eye size={17} />
                  )}
                </button>
              </div>
            </label>

            <div className="form-between">
              <label className="remember">
                <input type="checkbox" />
                Remember me
              </label>

              <a href="#">Forgot password?</a>
            </div>

            {error && (
              <p
                role="alert"
                style={{
                  color: "#dc2626",
                  fontSize: "13px",
                  margin: "8px 0",
                }}
              >
                {error}
              </p>
            )}

            <button
              className="btn btn-primary btn-full"
              type="submit"
              disabled={loading}
            >
              {loading ? "Signing in..." : "Sign in"}

              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          <div className="demo-note">
            <ShieldCheck size={16} />

            <span>
              Secure authentication powered by Supabase.
            </span>
          </div>

          <p className="signup-copy">
            New to G-Learn?{" "}
            <a href="#">
              Contact your administrator
            </a>
          </p>
        </div>
      </div>
    </main>
  );
}
