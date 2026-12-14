import React from "react";
import { cardCls } from "../seo/seoUi";
import "./skeleton.css";

// Loading placeholders shaped like the content they stand in for, so the page does not jump
export const Bone = ({ className = "" }) => <span aria-hidden="true" className={`res-shimmer block rounded-md ${className}`} />;

const Status = ({ children, className = "" }) => (
  <div role="status" aria-label="Loading" className={className}>{children}</div>
);

const times = (n) => Array.from({ length: n }, (_, i) => i);

export const CardsSkeleton = ({ count = 4, className = "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4" }) => (
  <Status className={`grid gap-2 ${className}`}>
    {times(count).map((i) => (
      <div key={i} className="rounded-2xl border border-slate-200/80 dark:border-white/10 p-3 flex gap-3">
        <Bone className="h-9 w-9 !rounded-xl shrink-0" />
        <div className="flex-1 space-y-2">
          <Bone className="h-2.5 w-2/3" />
          <Bone className="h-5 w-1/3" />
          <Bone className="h-2.5 w-1/2" />
        </div>
      </div>
    ))}
  </Status>
);

export const TableSkeleton = ({ rows = 8 }) => (
  <Status className="rounded-xl border border-slate-200/80 dark:border-white/10 overflow-hidden">
    <div className="h-8 bg-slate-50 dark:bg-white/[0.04]" />
    {times(rows).map((i) => (
      <div key={i} className="flex items-center gap-4 px-3 py-2.5 border-t border-slate-100 dark:border-white/5">
        <Bone className="h-3 w-20" />
        <Bone className="h-6 w-6 !rounded-full shrink-0" />
        <Bone className="h-3 w-24" />
        <Bone className="h-3 flex-1" />
        <Bone className="h-3 w-16" />
        <Bone className="h-5 w-16 !rounded-full" />
        <Bone className="h-5 w-20 !rounded-full" />
      </div>
    ))}
  </Status>
);

export const ChartsSkeleton = () => (
  <Status className="grid grid-cols-1 xl:grid-cols-[2fr_1fr] gap-3">
    <div className={`${cardCls} p-3 space-y-3`}>
      <Bone className="h-4 w-48" />
      {times(6).map((i) => <Bone key={i} className="h-5 w-full" />)}
    </div>
    <div className={`${cardCls} p-3 space-y-3 flex flex-col items-center`}>
      <Bone className="h-4 w-40 self-start" />
      <Bone className="h-40 w-40 !rounded-full" />
      <Bone className="h-3 w-3/4" />
      <Bone className="h-3 w-2/3" />
    </div>
  </Status>
);

export const DetailSkeleton = () => (
  <Status className="space-y-4">
    <div className="flex gap-2"><Bone className="h-6 w-24 !rounded-full" /><Bone className="h-6 w-16 !rounded-full" /></div>
    <Bone className="h-2 w-full" />
    <div className="grid grid-cols-2 gap-3">
      {times(8).map((i) => <div key={i} className="space-y-1.5"><Bone className="h-2.5 w-20" /><Bone className="h-3.5 w-32" /></div>)}
    </div>
    <Bone className="h-24 w-full !rounded-xl" />
  </Status>
);

export const PageSkeleton = () => (
  <div className="p-3 md:p-4 space-y-3 max-w-[1680px] mx-auto">
    <div className={`${cardCls} flex items-center gap-3 px-3 py-2.5`}>
      <Bone className="h-9 w-9 !rounded-xl" />
      <div className="space-y-2"><Bone className="h-4 w-48" /><Bone className="h-3 w-72" /></div>
    </div>
    <Bone className="h-8 w-72 !rounded-xl" />
    <CardsSkeleton />
    <TableSkeleton />
  </div>
);
