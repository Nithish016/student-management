import React from 'react';
import { Mail, Phone, Building2, GraduationCap } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { getInitials } from '@/utils/formatters';

export function ProfileCard({ user, subtitle, code, department, meta = [], status = 'ACTIVE' }) {
  return (
    <Card className="overflow-hidden">
      <div className="h-2 bg-gradient-to-r from-slate-900 via-indigo-800 to-indigo-600" />
      <CardContent className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="h-14 w-14 border-2 border-indigo-100">
              {user?.avatar && <AvatarImage src={user.avatar} alt={user?.name} />}
              <AvatarFallback className="bg-indigo-700 text-base font-bold text-white">
                {getInitials(user?.name)}
              </AvatarFallback>
            </Avatar>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">{user?.name}</h2>
                {code && (
                  <span className="rounded bg-indigo-50 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-700">
                    {code}
                  </span>
                )}
                <Badge status={status}>{status}</Badge>
              </div>
              {subtitle && <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                {user?.email && (
                  <span className="flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5 text-slate-400" /> {user.email}
                  </span>
                )}
                {user?.phone && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 text-slate-400" /> {user.phone}
                  </span>
                )}
                {department && (
                  <span className="flex items-center gap-1">
                    <Building2 className="h-3.5 w-3.5 text-slate-400" /> {department}
                  </span>
                )}
              </div>
            </div>
          </div>

          {meta.length > 0 && (
            <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-3 sm:border-t-0 sm:pt-0">
              {meta.map((item) => (
                <div key={item.label} className="rounded-lg bg-slate-50 px-3 py-2 text-left border border-slate-100">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    {item.label}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-slate-800">
                    <GraduationCap className="h-3.5 w-3.5 text-indigo-600" />
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
