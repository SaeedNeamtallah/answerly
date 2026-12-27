"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Info, Loader2, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { forgotPassword } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const schema = z.object({
  email: z.string().email("Please enter a valid email address"),
});

type FormValues = z.infer<typeof schema>;

export default function ForgotPasswordPage() {
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => forgotPassword(values.email),
    onSuccess: (data) => {
      toast.success(data.message || "If that email is registered, a reset link has been sent.");
      form.reset();
    },
    onError: (error) => toast.error(error instanceof ApiError ? error.message : "Failed to send reset link"),
  });

  return (
    <div className="w-full max-w-md">
      <Card className="border-0 shadow-xl lg:border-border/50 lg:shadow-2xl">
        <CardHeader className="space-y-4 px-8 pt-8 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
            <Mail className="size-5" />
          </div>
          <div>
            <CardTitle className="text-2xl text-[#162758]">Forgot Password</CardTitle>
            <CardDescription className="mt-2">
              Enter your registered email address and we will send you a link to reset your password.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-6 px-8 pb-8">
          <Alert className="border-slate-200 bg-slate-50 text-slate-700">
            <Info className="size-4" />
            <AlertDescription className="text-xs leading-relaxed">
              Email password recovery applies to accounts with a registered email address (for
              example, accounts linked with Google sign-in). Username-only accounts should contact
              their platform administrator to reset access.
            </AlertDescription>
          </Alert>

          <form className="space-y-4" onSubmit={form.handleSubmit((values) => mutation.mutate(values))}>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700">Email Address</label>
              <Input className="h-11" {...form.register("email")} placeholder="name@example.com" />
              <p className="text-xs text-rose-600">{form.formState.errors.email?.message}</p>
            </div>
            <Button
              type="submit"
              className="h-11 w-full rounded-lg bg-blue-600 hover:bg-blue-700"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Send Reset Link
            </Button>
          </form>

          <div className="text-center text-sm text-muted-foreground">
            Remember your password?{" "}
            <Link href="/login" className="font-medium text-blue-600 hover:underline">
              Sign in
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
