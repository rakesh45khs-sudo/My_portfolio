import {
  Cloud,
  Code2,
  Compass,
  Cpu,
  Database,
  Layers,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Terminal,
  Timer,
  Users,
} from 'lucide-react';
import React from 'react';

export function renderSkillIcon(iconKey: string, className = 'w-5 h-5'): React.ReactNode {
  switch (iconKey) {
    case 'code':
      return <Code2 className={className} />;
    case 'layers':
      return <Layers className={className} />;
    case 'cloud':
      return <Cloud className={className} />;
    case 'database':
      return <Database className={className} />;
    case 'cpu':
      return <Cpu className={className} />;
    case 'terminal':
      return <Terminal className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'users':
      return <Users className={className} />;
    case 'message':
      return <MessageSquare className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'clock':
      return <Timer className={className} />;
    case 'refresh':
      return <RefreshCw className={className} />;
    default:
      return <Code2 className={className} />;
  }
}

export const SKILL_ICON_OPTIONS = [
  { key: 'code', label: 'Code / Python' },
  { key: 'layers', label: 'Software Architecture' },
  { key: 'cloud', label: 'Cloud Computing' },
  { key: 'database', label: 'Database / SQL' },
  { key: 'cpu', label: 'AI & Problem Solving' },
  { key: 'terminal', label: 'Application Dev' },
  { key: 'sparkles', label: 'Quick Learner' },
  { key: 'users', label: 'Teamwork' },
  { key: 'message', label: 'Communication' },
  { key: 'compass', label: 'Critical Thinking' },
  { key: 'clock', label: 'Time Management' },
  { key: 'refresh', label: 'Adaptability' },
];
