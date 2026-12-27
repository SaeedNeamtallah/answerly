"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { GoogleLogin } from "@react-oauth/google";
import { useMutation } from "@tanstack/react-query";
import { Loader2, LockKeyhole, UserRound } from "lucide-react";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { googleLogin, signup } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { handleAuthenticatedRedirect, refreshCurrentUser } from "@/lib/auth/session";
import { useAuthStore } from "@/store/auth-store";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const schema = z
  .object({
    username: z.string().min(3, "Minimum 3 characters"),
    password: z.string().min(8, "Minimum 8 characters"),
    confirmPassword: z.string().min(8, "Confirm your password"),
    acceptTerms: z.boolean().refine((value) => value === true, {
      message: "Please confirm before creating an account",
    }),
  })
  .refine((value) => value.password === value.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type FormValues = z.infer<typeof schema>;

const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim() || "";

export default function SignupPage() {
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const accessToken = useAuthStore((state) => state.accessToken);
  const setAccessToken = useAuthStore((state) => state.setAccessToken);
  const clearSession = useAuthStore((state) => state.clearSession);
  const isSigningInRef = useRef(false);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      username: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
  });

  useEffect(() => {
    if (isHydrated && accessToken && !isSigningInRef.current) {
      handleAuthenticatedRedirect().catch(() => undefined);
    }
  }, [accessToken, isHydrated]);

  const mutation = useMutation({
    mutationFn: async (values: FormValues) =>
      signup({ username: values.username, password: values.password }),
    onSuccess: () => {
      toast.success("Account created. You can now sign in.");
      window.location.replace("/login");
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Signup failed"),
  });

  return (
    <div className="w-full max-w-md">
      <Card className="border-0 shadow-xl lg:border-border/50 lg:shadow-2xl">
        <CardHeader className="space-y-4 px-8 pb-0 pt-8">
          <div className="flex w-full border-b">
            <Link
              href="/login"
              className="flex-1 border-b-2 border-transparent pb-3 text-center text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              Login
            </Link>
            <Link
              href="/signup"
              className="flex-1 border-b-2 border-primary pb-3 text-center text-sm font-semibold text-primary"
            >
              Sign Up
            </Link>
          </div>

          <div className="pt-6 text-center">
            <CardTitle className="text-2xl text-[#162758]">Create your account</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 px-8 pb-8 pt-6">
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
              <label className="text-sm font-medium text-slate-700">Password</label>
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
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">Confirm password</label>
              <div className="relative">
                <LockKeyhole className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <Input
                  type="password"
                  placeholder="••••••••••••"
                  className="h-11 pl-9"
                  {...form.register("confirmPassword")}
                />
              </div>
              <p className="text-xs text-rose-600">{form.formState.errors.confirmPassword?.message}</p>
            </div>

            <div className="space-y-1 pt-2">
              <div className="flex items-start space-x-2">
                <input
                  type="checkbox"
                  id="terms"
                  className="mt-0.5 size-4 rounded border-gray-300 text-blue-600 focus:ring-blue-600"
                  {...form.register("acceptTerms")}
                />
                <label htmlFor="terms" className="text-xs leading-relaxed text-slate-600">
                  I confirm I am authorized to create a workspace account and agree to the platform
                  acceptable use policies.
                </label>
              </div>
              <p className="text-xs text-rose-600">{form.formState.errors.acceptTerms?.message}</p>
            </div>

            <Button
              type="submit"
              className="h-11 w-full rounded-lg bg-blue-600 hover:bg-blue-700"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Create account
            </Button>

            {googleClientId ? (
              <>
                <div className="relative py-2">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-white px-4 text-muted-foreground">Or sign up with</span>
                  </div>
                </div>

                <div className="flex justify-center">
                  <GoogleLogin
                    onSuccess={async (credentialResponse) => {
                      if (credentialResponse.credential) {
                        isSigningInRef.current = true;
                        try {
                          const payload = await googleLogin(credentialResponse.credential);
                          if (!payload.access_token) {
                            throw new Error("Authentication response did not include an access token.");
                          }
                          setAccessToken(payload.access_token);
                          const user = await refreshCurrentUser();
                          toast.success(`Welcome back, ${user.username}`);
                          await handleAuthenticatedRedirect();
                        } catch (error) {
                          isSigningInRef.current = false;
                          clearSession();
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
            Already have an account?{" "}
            <Link href="/login" className="font-medium text-blue-600 hover:underline">
              Login
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
