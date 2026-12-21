import React from 'react';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Pagination } from './Pagination';
import { EmptyState } from './EmptyState';
import { TableSkeleton } from './SkeletonLoader';

export function DataTable({
  columns = [],
  data = [],
  loading = false,
  meta = null,
  onPageChange,
  emptyIcon,
  emptyTitle = 'No records found',
  emptyDescription,
  emptyAction,
  renderRow,
}) {
  return (
    <Card className="overflow-hidden">
      {loading ? (
        <TableSkeleton rows={6} cols={columns.length || 5} />
      ) : data.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={emptyIcon}
            title={emptyTitle}
            description={emptyDescription}
            action={emptyAction}
          />
        </div>
      ) : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((col) => (
                  <TableHead key={col.key || col.label} className={col.className}>
                    {col.label}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>{data.map((row, idx) => renderRow(row, idx))}</TableBody>
          </Table>
          {meta && onPageChange && <Pagination meta={meta} onPageChange={onPageChange} />}
        </>
      )}
    </Card>
  );
}
