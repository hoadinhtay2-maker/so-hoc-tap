import {
  Baby,
  BookOpen,
  Brain,
  ClipboardList,
  Droplets,
  GraduationCap,
  Landmark,
  Languages,
  Laptop,
  Leaf,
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
  const s = subject.toLocaleLowerCase('vi');
  const Icon = s.includes('dược')
    ? Pill
    : s.includes('hình ảnh') || s.includes('cđha')
    ? ScanLine
    : s.includes('giải phẫu')
    ? Microscope
    : s.includes('nội') || s.includes('ngoại')
    ? Stethoscope
    : s.includes('môi trường')
    ? Leaf
    : s.includes('hành vi') || s.includes('gdsk') || s.includes('tâm thần')
    ? Brain
    : s.includes('huyết học')
    ? Droplets
    : s.includes('tin học')
    ? Laptop
    : s.includes('lịch sử đảng') || s.includes('tư tưởng')
    ? Landmark
    : s.includes('phụ sản') || s.includes('nhi')
    ? Baby
    : s.includes('destination') || s.includes('vstep')
    ? Languages
    : s.includes('kỹ năng')
    ? Palette
    : s.includes('lặt vặt')
    ? ClipboardList
    : s.includes('sinh lý')
    ? GraduationCap
    : BookOpen;

  return <Icon size={size} className={className} aria-hidden="true" strokeWidth={1.9} />;
}
