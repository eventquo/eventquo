import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  ResponsiveDialog as Dialog,
  ResponsiveDialogContent as DialogContent,
  ResponsiveDialogHeader as DialogHeader,
  ResponsiveDialogTitle as DialogTitle,
} from "@/components/ui/responsive-dialog";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Loader2, GitMerge, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

interface Contact {
  id: string;
  first_name: string;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  company_name: string | null;
  notes: string | null;
  client_type: string;
  created_at: string;
  [k: string]: any;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactIds: string[];
  onMerged?: (primaryId: string) => void;
}

const fmtName = (c: Contact) =>
  `${c.first_name ?? ""} ${c.last_name ?? ""}`.trim() || c.email || "Unnamed";

const isEmpty = (v: unknown) =>
  v === null || v === undefined || (typeof v === "string" && v.trim() === "");

const PREVIEW_FIELDS: { key: string; label: string }[] = [
  { key: "first_name", label: "First Name" },
  { key: "last_name", label: "Last Name" },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "company_name", label: "Company" },
  { key: "address", label: "Address" },
  { key: "website", label: "Website" },
  { key: "client_type", label: "Type" },
];

const MergeContactsDialog = ({ open, onOpenChange, contactIds, onMerged }: Props) => {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(false);
  const [primaryId, setPrimaryId] = useState<string>("");
  const [merging, setMerging] = useState(false);

  useEffect(() => {
    if (!open || contactIds.length === 0) return;
    setLoading(true);
    setPrimaryId("");
    (async () => {
      const { data } = await supabase
        .from("clients")
        .select("*")
        .in("id", contactIds);
      const sorted = (data || []).sort(
        (a: any, b: any) =>
          contactIds.indexOf(a.id) - contactIds.indexOf(b.id),
      );
      setContacts(sorted as Contact[]);
      if (sorted[0]) setPrimaryId(sorted[0].id);
      setLoading(false);
    })();
  }, [open, contactIds]);

  const primary = useMemo(
    () => contacts.find((c) => c.id === primaryId),
    [contacts, primaryId],
  );
  const dupes = useMemo(
    () => contacts.filter((c) => c.id !== primaryId),
    [contacts, primaryId],
  );

  const previewValue = (key: string) => {
    if (!primary) return "—";
    if (!isEmpty(primary[key])) return String(primary[key]);
    const fallback = dupes.find((d) => !isEmpty(d[key]));
    return fallback ? `${fallback[key]} (from ${fmtName(fallback)})` : "—";
  };

  const handleMerge = async () => {
    if (!primary) return;
    setMerging(true);
    const duplicate_ids = dupes.map((d) => d.id);
    const { data, error } = await supabase.functions.invoke("merge-contacts", {
      body: { primary_id: primary.id, duplicate_ids },
    });
    setMerging(false);
    if (error || (data as any)?.error) {
      toast.error(`Merge failed: ${error?.message || (data as any)?.error || "Unknown error"}`);
      return;
    }
    toast.success(`Merged ${duplicate_ids.length} contact${duplicate_ids.length > 1 ? "s" : ""} into ${fmtName(primary)}`);
    onMerged?.(primary.id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitMerge className="w-5 h-5" />
            Merge {contactIds.length} contacts
          </DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-5 mt-2">
            <div className="rounded-md border-l-4 border-amber-500 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                The primary contact is kept. Other contacts and their duplicate links
                are deleted; their notes are appended, and empty fields on the primary
                are filled from the others.
              </span>
            </div>

            <div>
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                Choose Primary Contact
              </Label>
              <RadioGroup value={primaryId} onValueChange={setPrimaryId} className="mt-2 space-y-2">
                {contacts.map((c) => (
                  <label
                    key={c.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                      primaryId === c.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"
                    }`}
                  >
                    <RadioGroupItem value={c.id} className="mt-1" />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm">{fmtName(c)}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {c.email || "no email"} · {c.phone || "no phone"} · {c.client_type}
                      </div>
                    </div>
                  </label>
                ))}
              </RadioGroup>
            </div>

            {primary && (
              <div>
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Merged Result Preview
                </Label>
                <div className="mt-2 rounded-lg border bg-muted/30 divide-y divide-border">
                  {PREVIEW_FIELDS.map((f) => (
                    <div key={f.key} className="grid grid-cols-3 gap-3 px-3 py-2 text-xs">
                      <span className="text-muted-foreground">{f.label}</span>
                      <span className="col-span-2 truncate">{previewValue(f.key)}</span>
                    </div>
                  ))}
                  <div className="px-3 py-2 text-xs">
                    <span className="text-muted-foreground">Notes</span>
                    <p className="mt-1 text-foreground">
                      All notes from {contacts.length} contacts will be appended together with source headers.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={merging}>
                Cancel
              </Button>
              <Button
                onClick={handleMerge}
                disabled={merging || !primary || dupes.length === 0}
                className="gap-2 bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              >
                {merging && <Loader2 className="w-4 h-4 animate-spin" />}
                Merge {dupes.length} into {primary ? fmtName(primary) : "primary"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default MergeContactsDialog;
