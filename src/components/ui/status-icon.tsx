import {
  CircleCheckIcon,
  CircleAlertIcon,
  FileQuestionIcon,
  ClipboardPenIcon,
  LoaderCircle,
} from 'lucide-react'

import { VaultJob } from '@/lib/types'
import { cn } from '@/lib/utils'

export interface StatusIconProps {
  job: VaultJob
  size?: number
  className?: string
}

export function StatusIcon({ job, size = 24, className }: StatusIconProps) {
  if (!job.processed_at) {
    return <LoaderCircle size={size} className={cn("text-gray-500 animate-spin", className)} />
  }

  switch (job.status) {
    case 'failed':
      return <CircleAlertIcon size={size} className={cn("text-destructive", className)} />
    case 'draft':
      return <ClipboardPenIcon size={size} className={cn("text-gray-500", className)} />
    case 'processing':
      return <LoaderCircle size={size} className={cn("text-gray-500 animate-spin", className)} />
    case 'processed':
      return <CircleCheckIcon size={size} className={cn("text-green-500", className)} />
    default:
      return <FileQuestionIcon size={size} className={cn("text-gray-500", className)} />
  }
}