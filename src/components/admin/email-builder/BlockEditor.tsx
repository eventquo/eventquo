import { useState, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Trash2, Upload, Plus, UserCheck } from 'lucide-react';
import { Block, BlockProps, EMAIL_SAFE_FONTS, SocialLink } from './types';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import ClickTagPicker from './ClickTagPicker';

interface BlockEditorProps {
  block: Block;
  onUpdate: (props: Partial<BlockProps>) => void;
  onDelete: () => void;
}

const SOCIAL_PLATFORMS: SocialLink['platform'][] = ['facebook', 'instagram', 'twitter', 'linkedin', 'youtube', 'tiktok', 'website'];

const BlockEditor = ({ block, onUpdate, onDelete }: BlockEditorProps) => {
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const p = block.props;

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast.error('Max 5 MB'); return; }
    setUploading(true);
    const ext = file.name.split('.').pop();
    const path = `email-builder/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await supabase.storage.from('email-assets').upload(path, file, { cacheControl: '31536000', upsert: false });
    if (error) { toast.error('Upload failed'); setUploading(false); return; }
    const { data: urlData } = supabase.storage.from('email-assets').getPublicUrl(path);
    const propKey = block.type === 'signature' ? 'sigPhoto' : 'src';
    onUpdate({ [propKey]: urlData.publicUrl });
    setUploading(false);
  };

  const SectionLabel = ({ children }: { children: React.ReactNode }) => (
    <label className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mt-3 first:mt-0">{children}</label>
  );

  return (
    <div className="w-64 shrink-0 border-l border-border bg-muted/20 overflow-y-auto">
      <div className="px-4 py-4 border-b border-border flex items-center justify-between">
        <h3 className="font-sans font-semibold text-sm capitalize">{block.type} Block</h3>
        <button onClick={onDelete} className="p-1 text-muted-foreground hover:text-destructive transition-colors">
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-3 space-y-3">
        {/* TEXT / HEADING content */}
        {(block.type === 'text' || block.type === 'heading') && (
          <>
            <div className="rounded-md bg-muted/40 px-3 py-2 text-xs text-muted-foreground italic">
              Click the text on the canvas to edit directly. Use the floating toolbar to format.
            </div>
            <SectionLabel>Typography</SectionLabel>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Size</Label>
                <Input type="number" min={10} max={72} value={p.fontSize || 15} onChange={(e) => onUpdate({ fontSize: +e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Weight</Label>
                <Select value={p.fontWeight || '400'} onValueChange={(v) => onUpdate({ fontWeight: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {['300', '400', '500', '600', '700'].map((w) => (
                      <SelectItem key={w} value={w}>{w}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs">Color</Label>
              <div className="flex gap-2 items-center">
                <input type="color" value={p.color || '#333333'} onChange={(e) => onUpdate({ color: e.target.value })} className="w-8 h-8 rounded border border-input cursor-pointer" />
                <Input value={p.color || '#333333'} onChange={(e) => onUpdate({ color: e.target.value })} className="flex-1" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Alignment</Label>
              <div className="flex gap-1">
                {(['left', 'center', 'right'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => onUpdate({ textAlign: a })}
                    className={`flex-1 py-1.5 rounded-md border text-xs font-medium transition-colors ${p.textAlign === a ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border hover:bg-muted'}`}
                  >
                    {a.charAt(0).toUpperCase() + a.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-xs">Line Height</Label>
              <Slider min={1} max={2.5} step={0.1} value={[p.lineHeight || 1.5]} onValueChange={([v]) => onUpdate({ lineHeight: v })} />
              <span className="text-xs text-muted-foreground">{p.lineHeight || 1.5}</span>
            </div>
            <div>
              <Label className="text-xs">Font</Label>
              <Select value={p.fontFamily || ''} onValueChange={(v) => onUpdate({ fontFamily: v })}>
                <SelectTrigger><SelectValue placeholder="Inherit" /></SelectTrigger>
                <SelectContent>
                  {EMAIL_SAFE_FONTS.map((f) => (
                    <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}

        {/* IMAGE / LOGO */}
        {(block.type === 'image' || block.type === 'logo') && (
          <>
            <SectionLabel>Image</SectionLabel>
            {p.src && (
              <img src={p.src} alt="" className="w-full rounded border border-border" />
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
            <Button type="button" variant="outline" size="sm" className="w-full gap-2" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <Upload className="w-3.5 h-3.5" /> {uploading ? 'Uploading…' : p.src ? 'Replace' : 'Upload Image'}
            </Button>
            <div>
              <Label className="text-xs">Or paste URL</Label>
              <Input value={p.src || ''} onChange={(e) => onUpdate({ src: e.target.value })} placeholder="https://…" />
            </div>
            <div>
              <Label className="text-xs">Width (%)</Label>
              <Slider min={10} max={100} step={1} value={[p.width || 100]} onValueChange={([v]) => onUpdate({ width: v })} />
              <span className="text-xs text-muted-foreground">{p.width || 100}%</span>
            </div>
            <div>
              <Label className="text-xs">Alignment</Label>
              <div className="flex gap-1">
                {(['left', 'center', 'right'] as const).map((a) => (
                  <button key={a} type="button" onClick={() => onUpdate({ align: a })} className={`flex-1 py-1.5 rounded-md border text-xs font-medium transition-colors ${p.align === a ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border hover:bg-muted'}`}>
                    {a.charAt(0).toUpperCase() + a.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label className="text-xs">Border Radius</Label>
              <Slider min={0} max={50} step={1} value={[p.borderRadius || 0]} onValueChange={([v]) => onUpdate({ borderRadius: v })} />
            </div>
            {block.type === 'logo' && (
              <>
                <div>
                  <Label className="text-xs">Link URL</Label>
                  <Input value={p.linkUrl || ''} onChange={(e) => onUpdate({ linkUrl: e.target.value })} placeholder="https://…" />
                </div>
                {p.linkUrl && (
                  <ClickTagPicker
                    value={p.clickTagId}
                    onChange={(tagId) => onUpdate({ clickTagId: tagId })}
                  />
                )}
              </>
            )}
            <div>
              <Label className="text-xs">Alt Text</Label>
              <Input value={p.alt || ''} onChange={(e) => onUpdate({ alt: e.target.value })} />
            </div>
          </>
        )}

        {/* BUTTON */}
        {block.type === 'button' && (
          <>
            <SectionLabel>Button</SectionLabel>
            <div>
              <Label className="text-xs">Label</Label>
              <Input value={p.label || ''} onChange={(e) => onUpdate({ label: e.target.value })} />
            </div>
            <div>
              <Label className="text-xs">URL</Label>
              <Input value={p.url || ''} onChange={(e) => onUpdate({ url: e.target.value })} placeholder="https://…" />
            </div>
            <ClickTagPicker
              value={p.clickTagId}
              onChange={(tagId) => onUpdate({ clickTagId: tagId })}
            />
            <SectionLabel>Style</SectionLabel>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">BG Color</Label>
                <div className="flex gap-1 items-center">
                  <input type="color" value={p.backgroundColor || '#131919'} onChange={(e) => onUpdate({ backgroundColor: e.target.value })} className="w-7 h-7 rounded border border-input cursor-pointer" />
                  <Input value={p.backgroundColor || '#131919'} onChange={(e) => onUpdate({ backgroundColor: e.target.value })} className="flex-1 text-xs" />
                </div>
              </div>
              <div>
                <Label className="text-xs">Text Color</Label>
                <div className="flex gap-1 items-center">
                  <input type="color" value={p.textColor || '#ffffff'} onChange={(e) => onUpdate({ textColor: e.target.value })} className="w-7 h-7 rounded border border-input cursor-pointer" />
                  <Input value={p.textColor || '#ffffff'} onChange={(e) => onUpdate({ textColor: e.target.value })} className="flex-1 text-xs" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Font Size</Label>
                <Input type="number" min={10} max={36} value={p.fontSize || 15} onChange={(e) => onUpdate({ fontSize: +e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Radius</Label>
                <Input type="number" min={0} max={50} value={p.btnBorderRadius || 6} onChange={(e) => onUpdate({ btnBorderRadius: +e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Pad X</Label>
                <Input type="number" min={4} max={80} value={p.paddingX || 32} onChange={(e) => onUpdate({ paddingX: +e.target.value })} />
              </div>
              <div>
                <Label className="text-xs">Pad Y</Label>
                <Input type="number" min={4} max={40} value={p.paddingY || 14} onChange={(e) => onUpdate({ paddingY: +e.target.value })} />
              </div>
            </div>
            <div>
              <Label className="text-xs">Alignment</Label>
              <div className="flex gap-1">
                {(['left', 'center', 'right'] as const).map((a) => (
                  <button key={a} type="button" onClick={() => onUpdate({ textAlign: a })} className={`flex-1 py-1.5 rounded-md border text-xs font-medium transition-colors ${p.textAlign === a ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border hover:bg-muted'}`}>
                    {a.charAt(0).toUpperCase() + a.slice(1)}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Switch checked={p.fullWidth || false} onCheckedChange={(v) => onUpdate({ fullWidth: v })} />
              <Label className="text-xs">Full Width</Label>
            </div>
          </>
        )}

        {/* DIVIDER */}
        {block.type === 'divider' && (
          <>
            <SectionLabel>Divider</SectionLabel>
            <div>
              <Label className="text-xs">Color</Label>
              <div className="flex gap-2 items-center">
                <input type="color" value={p.borderColor || '#e0e0e0'} onChange={(e) => onUpdate({ borderColor: e.target.value })} className="w-8 h-8 rounded border border-input cursor-pointer" />
                <Input value={p.borderColor || '#e0e0e0'} onChange={(e) => onUpdate({ borderColor: e.target.value })} className="flex-1" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Width (px)</Label>
              <Slider min={1} max={8} step={1} value={[p.borderWidth || 1]} onValueChange={([v]) => onUpdate({ borderWidth: v })} />
            </div>
            <div>
              <Label className="text-xs">Style</Label>
              <Select value={p.borderStyle || 'solid'} onValueChange={(v) => onUpdate({ borderStyle: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {['solid', 'dashed', 'dotted'].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}

        {/* SPACER */}
        {block.type === 'spacer' && (
          <>
            <SectionLabel>Spacer</SectionLabel>
            <div>
              <Label className="text-xs">Height (px)</Label>
              <Slider min={4} max={120} step={2} value={[p.height || 24]} onValueChange={([v]) => onUpdate({ height: v })} />
              <span className="text-xs text-muted-foreground">{p.height || 24}px</span>
            </div>
          </>
        )}

        {/* SOCIAL */}
        {block.type === 'social' && (
          <>
            <SectionLabel>Social Links</SectionLabel>
            {(p.links || []).map((link, i) => (
              <div key={i} className="flex gap-1.5 items-center">
                <Select value={link.platform} onValueChange={(v) => {
                  const links = [...(p.links || [])];
                  links[i] = { ...links[i], platform: v as SocialLink['platform'] };
                  onUpdate({ links });
                }}>
                  <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SOCIAL_PLATFORMS.map((pl) => (
                      <SelectItem key={pl} value={pl}>{pl}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  value={link.url}
                  onChange={(e) => {
                    const links = [...(p.links || [])];
                    links[i] = { ...links[i], url: e.target.value };
                    onUpdate({ links });
                  }}
                  placeholder="URL"
                  className="flex-1 text-xs"
                />
                <button onClick={() => {
                  const links = (p.links || []).filter((_, j) => j !== i);
                  onUpdate({ links });
                }} className="p-1 text-muted-foreground hover:text-destructive">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" className="w-full gap-1" onClick={() => onUpdate({ links: [...(p.links || []), { platform: 'website', url: '#' }] })}>
              <Plus className="w-3 h-3" /> Add Link
            </Button>
            <div>
              <Label className="text-xs">Icon Size</Label>
              <Slider min={16} max={48} step={2} value={[p.iconSize || 24]} onValueChange={([v]) => onUpdate({ iconSize: v })} />
            </div>
          </>
        )}

        {/* SIGNATURE */}
        {block.type === 'signature' && (
          <>
            <SectionLabel>Photo</SectionLabel>
            {p.sigPhoto && (
              <img src={p.sigPhoto} alt="" className="w-16 h-16 rounded-full object-cover border-2 border-border mx-auto" />
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-2"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" /> {uploading ? 'Uploading…' : p.sigPhoto ? 'Replace Photo' : 'Upload Photo'}
            </Button>
            {p.sigPhoto && (
              <Button type="button" variant="ghost" size="sm" className="w-full text-xs text-muted-foreground" onClick={() => onUpdate({ sigPhoto: '' })}>
                Remove Photo
              </Button>
            )}
            <SectionLabel>Signature Details</SectionLabel>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-2"
              onClick={async () => {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user) { toast.error('Not signed in'); return; }
                const { data: profile } = await supabase
                  .from('profiles')
                  .select('first_name, last_name, full_name, email, phone, website, avatar_url, company_name, company_slogan, job_title, mobile_phone, phone_extension')
                  .eq('id', user.id)
                  .maybeSingle();
                if (!profile) { toast.error('No profile found'); return; }
                const fullName = (profile as any).full_name || `${(profile as any).first_name || ''} ${(profile as any).last_name || ''}`.trim();
                onUpdate({
                  sigName: fullName || (p.sigName || ''),
                  sigTitle: (profile as any).job_title || p.sigTitle || '',
                  sigCompany: (profile as any).company_name || p.sigCompany || '',
                  sigPhone: (profile as any).phone || p.sigPhone || '',
                  sigMobile: (profile as any).mobile_phone || p.sigMobile || '',
                  sigExtension: (profile as any).phone_extension || p.sigExtension || '',
                  sigEmail: (profile as any).email || user.email || p.sigEmail || '',
                  sigWebsite: (profile as any).website || p.sigWebsite || '',
                  sigPhoto: (profile as any).avatar_url || p.sigPhoto || '',
                });
                toast.success('Filled from your profile');
              }}
            >
              <UserCheck className="w-3.5 h-3.5" /> Use my profile
            </Button>
            <div>
              <Label className="text-xs">Name</Label>
              <Input value={p.sigName || ''} onChange={(e) => onUpdate({ sigName: e.target.value })} placeholder="Your Name" />
            </div>
            <div>
              <Label className="text-xs">Title / Role</Label>
              <Input value={p.sigTitle || ''} onChange={(e) => onUpdate({ sigTitle: e.target.value })} placeholder="Your Title" />
            </div>
            <div>
              <Label className="text-xs">Company</Label>
              <Input value={p.sigCompany || ''} onChange={(e) => onUpdate({ sigCompany: e.target.value })} placeholder="Company Name" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label className="text-xs">Phone</Label>
                <Input value={p.sigPhone || ''} onChange={(e) => onUpdate({ sigPhone: e.target.value })} placeholder="(555) 123-4567" />
              </div>
              <div>
                <Label className="text-xs">Extension</Label>
                <Input value={p.sigExtension || ''} onChange={(e) => onUpdate({ sigExtension: e.target.value })} placeholder="101" />
              </div>
            </div>
            <div>
              <Label className="text-xs">Mobile / Cell</Label>
              <Input value={p.sigMobile || ''} onChange={(e) => onUpdate({ sigMobile: e.target.value })} placeholder="(555) 987-6543" />
            </div>
            <div>
              <Label className="text-xs">Email</Label>
              <Input value={p.sigEmail || ''} onChange={(e) => onUpdate({ sigEmail: e.target.value })} placeholder="hello@company.com" />
            </div>
            <div>
              <Label className="text-xs">Website</Label>
              <Input value={p.sigWebsite || ''} onChange={(e) => onUpdate({ sigWebsite: e.target.value })} placeholder="www.company.com" />
            </div>
            <SectionLabel>Style</SectionLabel>
            <div>
              <Label className="text-xs">Text Color</Label>
              <div className="flex gap-2 items-center">
                <input type="color" value={p.color || '#333333'} onChange={(e) => onUpdate({ color: e.target.value })} className="w-8 h-8 rounded border border-input cursor-pointer" />
                <Input value={p.color || '#333333'} onChange={(e) => onUpdate({ color: e.target.value })} className="flex-1" />
              </div>
            </div>
          </>
        )}

        {/* HTML */}
        {block.type === 'html' && (
          <>
            <SectionLabel>HTML Content</SectionLabel>
            <div className="space-y-2">
              <Label className="text-xs">Edit HTML Code</Label>
              <textarea
                value={p.content || ''}
                onChange={(e) => onUpdate({ content: e.target.value })}
                className="w-full min-h-[200px] rounded-md border border-input bg-background px-3 py-2 text-xs font-mono ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                placeholder="Paste HTML from Canva or any email design tool..."
              />
              <p className="text-[10px] text-muted-foreground">This block renders raw HTML in the final email.</p>
            </div>
            <SectionLabel>Style</SectionLabel>
            <div>
              <Label className="text-xs">Border Radius</Label>
              <Slider min={0} max={24} step={1} value={[p.htmlBorderRadius || 0]} onValueChange={([v]) => onUpdate({ htmlBorderRadius: v })} />
              <span className="text-xs text-muted-foreground">{p.htmlBorderRadius || 0}px</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default BlockEditor;
