import TurnstileWidget, { useCaptcha } from "@/components/common/TurnstileWidget";
import React, { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiClient } from "@/api/apiClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { UserPlus, Mail, Lock, Loader2 } from "lucide-react";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import AuthLayout from "@/components/AuthLayout";
import GoogleIcon from "@/components/GoogleIcon";
import { toast } from "@/components/ui/use-toast";
import { safeReturnTo } from "@/lib/authReturnTo";
import SignupLegalNotice from "@/components/legal/SignupLegalNotice";
import { useAuth } from "@/lib/AuthContext";
import { authPageDestination } from "../../shared/onboarding/handoff.js";

export default function Register() {
  const navigate = useNavigate();
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const captcha = useCaptcha();
  const [loading, setLoading] = useState(false);
  const [showOtp, setShowOtp] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const validatedReturnTo = safeReturnTo();
  const signupDestination = authPageDestination(window.location.search, validatedReturnTo, "/start");
  const memberDestination = authPageDestination(window.location.search, validatedReturnTo, "/mind");

  // If already authenticated, redirect to destination
  useEffect(() => {
    if (!isLoadingAuth && isAuthenticated) {
      navigate(showOtp ? signupDestination : memberDestination, { replace: true });
    }
  }, [isAuthenticated, isLoadingAuth, showOtp, signupDestination, memberDestination, navigate]);



  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }
    if (loading) return;
    const captchaToken = captcha.consume();
    if (!captchaToken) return;
    setLoading(true);
    try {
      await apiClient.auth.register({ email, password, captchaToken });
      captcha.reset();
      setShowOtp(true);
    } catch (err) {
      // Collision guard: existing account (possibly created via Google) — send
      // them to log in rather than leaving them stuck on "registration failed".
      const msg = String(err?.message || "");
      if (/already|exists|registered|in use/i.test(msg)) {
        setError("An account with this email already exists. Log in instead — use “Continue with Google” if you signed up that way.");
      } else {
        setError(msg || "Registration failed");
      }
      captcha.reset();
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setError("");
    setLoading(true);
    try {
      const result = await apiClient.auth.verifyOtp({ email, token: otpCode, type: "signup" });
      if (result?.access_token) {
        apiClient.auth.setToken(result.access_token);
      }
      navigate(signupDestination, { replace: true });
    } catch (err) {
      setError(err.message || "Invalid verification code");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (loading) return;
    const captchaToken = captcha.consume();
    if (!captchaToken) return;
    setLoading(true);
    setError("");
    try {
      await apiClient.auth.resendOtp(email, captchaToken);
      toast({
        title: "Code sent",
        description: "Check your email for the new code.",
      });
    } catch (err) {
      setError(err.message || "Failed to resend code");
    } finally {
      captcha.reset();
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError("");
    try {
      await apiClient.auth.loginWithProvider("google", signupDestination);
    } catch (err) {
      setError(err?.message || "Google sign-up could not start. Please try again.");
    }
  };

  if (showOtp) {
    return (
      <AuthLayout
        icon={Mail}
        title="Verify your email"
        subtitle={`We sent a code to ${email}`}
      >
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
            {error}
          </div>
        )}
        <div className="flex justify-center mb-6">
          <InputOTP
            maxLength={6}
            value={otpCode}
            onChange={setOtpCode}
            autoFocus
            autoComplete="one-time-code"
          >
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button
          className="w-full h-12 font-medium"
          onClick={handleVerify}
          disabled={loading || otpCode.length < 6}
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Verifying...
            </>
          ) : (
            "Verify"
          )}
        </Button>
        <TurnstileWidget key={captcha.attempt} action="resend" onToken={captcha.onToken} />
        <p className="text-center text-sm text-muted-foreground mt-4">
          Didn't receive the code?{" "}
          <button disabled={loading || !captcha.ready} onClick={handleResend} className="text-primary font-medium hover:underline">
            Resend
          </button>
        </p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      icon={UserPlus}
      title="Create your account"
      subtitle="Save your private story and continue across devices."
      footer={
        <>
          Already have an account?{" "}
          <Link
            to={"/login?returnTo=" + encodeURIComponent(memberDestination)}
            className="text-primary font-medium hover:underline"
          >
            Log in
          </Link>
        </>
      }
    >
      <SignupLegalNotice />
      <Button
        variant="outline"
        className="w-full h-12 text-sm font-medium mb-6"
        onClick={handleGoogle}
      >
        <GoogleIcon className="w-5 h-5 mr-2" />
        Continue with Google
      </Button>

      <div className="relative mb-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-border" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-3 text-muted-foreground">or</span>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-destructive/10 text-destructive text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm">Confirm Password</Label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="confirm"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="pl-10 h-12"
              required
            />
          </div>
        </div>
        <TurnstileWidget key={captcha.attempt} action="register" onToken={captcha.onToken} />
        <Button type="submit" className="w-full h-12 font-medium" disabled={loading || !captcha.ready}>
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Creating account...
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
