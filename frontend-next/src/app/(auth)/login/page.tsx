"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { GoogleLogin } from "@react-oauth/google";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, Loader2, LockKeyhole, UserRound } from "lucide-react";
import { Suspense, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { googleLogin, login } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { getHealth } from "@/lib/api/health";
import { queryKeys } from "@/lib/api/queryKeys";
import { handleAuthenticatedRedirect, refreshCurrentUser } from "@/lib/auth/session";
import { useAuthStore } from "@/store/auth-store";

import { BackendUnavailableBanner } from "@/components/shared/BackendUnavailableBanner";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const schema = z.object({
  username: z.string().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

type FormValues = z.infer<typeof schema>;

const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || "";

function SessionExpiredBanner() {
  const searchParams = useSearchParams();
  if (searchParams.get("reason") !== "expired") {
    return null;
  }

  return (
    <Alert className="border-amber-200 bg-amber-50 text-amber-900">
      <AlertCircle className="size-4" />
      <AlertTitle>Session expired</AlertTitle>
      <AlertDescription>Please sign in again to continue.</AlertDescription>
    </Alert>
  );
}

export default function LoginPage() {
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const setAccessToken = useAuthStore((state) => state.setAccessToken);
  const clearSession = useAuthStore((state) => state.clearSession);
  const isSigningInRef = useRef(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { username: "", password: "" },
  });

  useEffect(() => {
    if (isHydrated && accessToken && !isSigningInRef.current) {
      handleAuthenticatedRedirect().catch(() => undefined);
    }
  }, [accessToken, isHydrated]);

  const healthQuery = useQuery({
    queryKey: queryKeys.health,
    queryFn: getHealth,
    retry: 0,
  });

  const completeSignIn = async (accessTokenValue: string | null) => {
    if (!accessTokenValue) {
      throw new Error("Authentication response did not include an access token.");
    }

    isSigningInRef.current = true;
    try {
      setAccessToken(accessTokenValue);
      const user = await refreshCurrentUser();
      toast.success(`Welcome back, ${user.username}`);
      await handleAuthenticatedRedirect();
    } catch (error) {
      isSigningInRef.current = false;
      clearSession();
      throw error;
    }
  };

  const mutation = useMutation({
    mutationFn: login,
    onSuccess: async (payload) => {
      try {
        await completeSignIn(payload.access_token);
      } catch (error) {
        toast.error(error instanceof ApiError ? error.message : "Failed to complete login");
      }
    },
    onError: (error) => {
      toast.error(error instanceof ApiError ? error.message : "Login failed");
    },
  });

  return (
    <div className="w-full max-w-md">
      <Card className="border-0 shadow-xl lg:border-border/50 lg:shadow-2xl">
        <CardHeader className="space-y-4 px-8 pb-0 pt-8">
          <div className="flex w-full border-b">
            <Link
              href="/login"
              className="flex-1 border-b-2 border-primary pb-3 text-center text-sm font-semibold text-primary"
            >
              Login
            </Link>
            <Link
              href="/signup"
              className="flex-1 border-b-2 border-transparent pb-3 text-center text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Sign Up
            </Link>
          </div>

          <div className="pt-6 text-center">
            <CardTitle className="text-2xl text-[#162758]">Welcome back</CardTitle>
          </div>
          {!healthQuery.isError && healthQuery.data ? (
            <div className="flex justify-center">
              <StatusBadge status={healthQuery.data.status} />
            </div>
          ) : null}
        </CardHeader>
        <CardContent className="space-y-6 px-8 pb-8 pt-6">
          <Suspense fallback={null}>
            <SessionExpiredBanner />
          </Suspense>

          {healthQuery.isError ? <BackendUnavailableBanner /> : null}

          <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">Username</label>
              <div className="relative">
                <UserRound className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <Input className="h-11 pl-9" placeholder="jane.doe" {...form.register("username")} />
              </div>
              <p className="text-xs text-rose-600">{form.formState.errors.username?.message}</p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-slate-700">Password</label>
                <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <LockKeyhole className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <Input
                  type="password"
                  placeholder="••••••••••••"
                  className="h-11 pl-9"
                  {...form.register("password")}
                />
              </div>
              <p className="text-xs text-rose-600">{form.formState.errors.password?.message}</p>
            </div>
            <Button
              type="submit"
              className="h-11 w-full rounded-lg bg-blue-600 hover:bg-blue-700"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Login
            </Button>

            {googleClientId ? (
              <>
                <div className="relative py-2">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-white px-4 text-muted-foreground">Or log in with</span>
                  </div>
                </div>

                <div className="flex justify-center">
                  <GoogleLogin
                    onSuccess={async (credentialResponse) => {
                      if (credentialResponse.credential) {
                        try {
                          const payload = await googleLogin(credentialResponse.credential);
                          await completeSignIn(payload.access_token);
                        } catch (error) {
                          toast.error(error instanceof ApiError ? error.message : "Google login failed");
                        }
                      }
                    }}
                    onError={() => {
                      toast.error("Google Login Failed");
                    }}
                  />
                </div>
              </>
            ) : null}
          </form>

          <div className="text-center text-sm text-muted-foreground">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="font-medium text-blue-600 hover:underline">
              Sign Up
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
