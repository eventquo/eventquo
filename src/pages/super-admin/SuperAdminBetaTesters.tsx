Looking at your SuperAdminBetaTesters component, I can see several areas for improvement. Here's an enhanced version with better organization, performance, and user experience:

```tsx
import { useState, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import {
  Users, Bug, Settings, Trash2, RefreshCw, CheckCircle2, XCircle, Clock, Check, Mail, Download,
  ArrowLeft, Phone, MessageSquare, Plus, Send, Loader2, FileText, User, StickyNote, Pencil,
  Paperclip, X, Braces, Save, Search, AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useAuth } from "@/hooks/useAuth";
import { format } from "date-fns";
import SATagPicker from "@/components/super-admin/SATagPicker";
import RichTextEditor from "@/components/admin/RichTextEditor";
import { EMAIL_TOKENS } from "@/components/admin/EmailTemplatesSettings";

// ── Types ──
interface BetaTester {
  id: string;
  email: string;
  full_name: string;
  company_name: string | null;
  status: string;
  beta_starts_at: string;
  beta_ends_at: string;
  chosen_post_beta_plan: string;
  bug_count: number;
  last_bug_at: string | null;
  notes: string | null;
  user_id: string | null;
  created_at: string;
}

interface ClientNote {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  comm_type: string;
  subject: string | null;
  file_name?: string | null;
  file_url?: string | null;
}

interface MsgTemplate { 
  id: string; 
  name: string; 
  subject: string | null; 
  body: string; 
}

interface BetaSettings {
  id: string;
  max_testers: number;
  beta_duration_months: number;
}

// ── Constants ──
const COMM_TYPES = [
  { value: "call", label: "Phone Call", icon: Phone },
  { value: "email", label: "Email", icon: Mail },
  { value: "text", label: "Text", icon: MessageSquare },
  { value: "other", label: "Other", icon: FileText },
] as const;

const SECTION_ICONS = {
  contact: { icon: User, color: "bg-blue-500" },
  notes: { icon: StickyNote, color: "bg-amber-500" },
  beta: { icon: Bug, color: "bg-purple-500" },
};

const STATUS_CONFIGS = {
  active: { 
    label: "Active", 
    style: "bg-emerald-500/20 text-emerald-300",
    icon: CheckCircle2 
  },
  expired: { 
    label: "Expired", 
    style: "bg-amber-500/20 text-amber-300",
    icon: Clock 
  },
  removed: { 
    label: "Removed", 
    style: "bg-red-500/20 text-red-300",
    icon: XCircle 
  },
} as const;

// ── Custom Hooks ──
const useDebounce = (value: string, delay: number) => {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const handler = setTimeout(() => set