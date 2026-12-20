import {
  BookOpen,
  ClipboardList,
  GraduationCap,
  Languages,
  Microscope,
  Palette,
  Pill,
  ScanLine,
  Stethoscope,
} from 'lucide-react';

export function SubjectIcon({
  subject,
  size = 16,
  className = '',
}: {
  subject: string;
  size?: number;
  className?: string;
}) {
  const Icon = subject.includes('Dược')
    ? Pill
    : subject.includes('hình ảnh')
    ? ScanLine
    : subject.includes('Giải phẫu')
    ? Microscope
    : subject.includes('Nội')
    ? Stethoscope
    : subject.includes('Destination') || subject.includes('Vstep')
    ? Languages
    : subject.includes('Kỹ năng')
    ? Palette
    : subject.includes('lặt vặt')
    ? ClipboardList
    : subject.includes('Sinh lý')
    ? GraduationCap
    : BookOpen;

  return <Icon size={size} className={className} aria-hidden="true" strokeWidth={1.9} />;
}
