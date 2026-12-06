import React from "react";
import { FilterProvider } from "@/components/providers/filter-provider";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <FilterProvider>{children}</FilterProvider>;
}
