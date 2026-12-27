"use client";

import { useState } from "react";
import { Menu } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { type NavItem, Sidebar } from "@/components/layout/Sidebar";

export function MobileNav({ items }: { items: NavItem[] }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="icon" className="lg:hidden" aria-label="Open navigation menu">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-64 border-r border-slate-200 bg-white p-0 text-slate-700">
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <Sidebar items={items} embedded onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
