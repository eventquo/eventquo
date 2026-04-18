import { Block, EmailTemplateData, Row, SocialLink } from './types';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const socialIcons: Record<string, string> = {
  facebook: 'https://cdn.jsdelivr.net/npm/simple-icons@v9/icons/facebook.svg',
  instagram: 'https://cdn.jsdelivr.net/npm/simple-icons@v9/icons/instagram.svg',
  twitter: 'https://cdn.jsdelivr.net/npm/simple-icons@v9/icons/x.svg',
  linkedin: 'https://cdn.jsdelivr.net/npm/simple-icons@v9/icons/linkedin.svg',
  youtube: 'https://cdn.jsdelivr.net/npm/simple-icons@v9/icons/youtube.svg',
  tiktok: 'https://cdn.jsdelivr.net/npm/simple-icons@v9/icons/tiktok.svg',
  website: 'https://cdn.jsdelivr.net/npm/simple-icons@v9/icons/googlechrome.svg',
};

function renderBlock(block: Block, fontFamily: string): string {
  const p = block.props;
  switch (block.type) {
    case 'text':
    case 'heading':
      return `<div style="font-family:${fontFamily};font-size:${p.fontSize || 15}px;font-weight:${p.fontWeight || '400'};color:${p.color || '#333'};text-align:${p.textAlign || 'left'};line-height:${p.lineHeight || 1.5};letter-spacing:${p.letterSpacing || 0}px;margin:0;padding:4px 0;">${p.content || ''}</div>`;

    case 'image':
    case 'logo': {
      if (!p.src) return '<div style="padding:16px;text-align:center;color:#999;">No image set</div>';
      const align = p.align || 'center';
      const marginMap = { left: '0 auto 0 0', center: '0 auto', right: '0 0 0 auto' };
      const img = `<img src="${esc(p.src)}" alt="${esc(p.alt || '')}" style="display:block;max-width:100%;width:${p.width || 100}%;border-radius:${p.borderRadius || 0}px;margin:${marginMap[align]};" />`;
      const tagAttr = p.clickTagId ? ` data-tag-id="${esc(p.clickTagId)}"` : '';
      return p.linkUrl ? `<a href="${esc(p.linkUrl)}" target="_blank"${tagAttr} style="display:block;">${img}</a>` : img;
    }

    case 'button': {
      const btnW = p.fullWidth ? 'width:100%;' : '';
      const tagAttr = p.clickTagId ? ` data-tag-id="${esc(p.clickTagId)}"` : '';
      return `<div style="text-align:${p.textAlign || 'center'};padding:8px 0;">
        <a href="${esc(p.url || '#')}" target="_blank"${tagAttr} style="display:inline-block;${btnW}background-color:${p.backgroundColor || '#131919'};color:${p.textColor || '#fff'};font-family:${fontFamily};font-size:${p.fontSize || 15}px;font-weight:${p.fontWeight || '600'};text-decoration:none;padding:${p.paddingY || 14}px ${p.paddingX || 32}px;border-radius:${p.btnBorderRadius || 6}px;text-align:center;box-sizing:border-box;">
          ${esc(p.label || 'Button')}
        </a>
      </div>`;
    }

    case 'divider':
      return `<hr style="border:none;border-top:${p.borderWidth || 1}px ${p.borderStyle || 'solid'} ${p.borderColor || '#e0e0e0'};margin:8px 0;" />`;

    case 'spacer':
      return `<div style="height:${p.height || 24}px;line-height:${p.height || 24}px;font-size:0;">&nbsp;</div>`;

    case 'social': {
      const links = (p.links || []) as SocialLink[];
      if (!links.length) return '';
      const icons = links.map(
        (l) =>
          `<a href="${esc(l.url)}" target="_blank" style="display:inline-block;margin:0 6px;"><img src="${socialIcons[l.platform] || ''}" width="${p.iconSize || 24}" height="${p.iconSize || 24}" alt="${l.platform}" style="display:block;" /></a>`
      ).join('');
      return `<div style="text-align:${p.textAlign || 'center'};padding:8px 0;">${icons}</div>`;
    }

    case 'signature': {
      const ff = fontFamily;
      const clr = p.color || '#333';
      const muted = '#6b7280';
      const photoHtml = p.sigPhoto
        ? `<img src="${esc(p.sigPhoto)}" alt="" style="width:56px;height:56px;border-radius:50%;object-fit:cover;border:2px solid #e2dad4;" />`
        : `<div style="width:56px;height:56px;border-radius:50%;background-color:#e2dad4;border:2px solid #e2dad4;text-align:center;line-height:52px;font-size:20px;font-weight:700;color:#131919;">${esc((p.sigName || 'Y')[0].toUpperCase())}</div>`;
      
      let info = '';
      info += `<div style="font-size:16px;font-weight:600;color:${clr};line-height:1.3;">${esc(p.sigName || 'Your Name')}</div>`;
      info += `<div style="font-size:13px;color:${muted};line-height:1.4;margin-top:1px;">${esc(p.sigTitle || 'Your Title')}</div>`;
      if (p.sigCompany) info += `<div style="font-size:12px;font-weight:500;color:${clr};margin-top:4px;letter-spacing:0.3px;text-transform:uppercase;">${esc(p.sigCompany)}</div>`;
      info += `<div style="width:28px;height:2px;background-color:#e2dad4;margin:8px 0;"></div>`;
      const contactLines: string[] = [];
      if (p.sigPhone) {
        const ext = p.sigExtension ? ` ext. ${esc(p.sigExtension)}` : '';
        contactLines.push(`<div>${esc(p.sigPhone)}${ext}</div>`);
      }
      if (p.sigMobile) contactLines.push(`<div>${esc(p.sigMobile)} <span style="color:${muted};font-size:11px;">(mobile)</span></div>`);
      if (p.sigEmail) contactLines.push(`<div><a href="mailto:${esc(p.sigEmail)}" style="color:#2563eb;text-decoration:none;">${esc(p.sigEmail)}</a></div>`);
      if (p.sigWebsite) contactLines.push(`<div><a href="https://${esc(p.sigWebsite)}" target="_blank" style="color:#2563eb;text-decoration:none;">${esc(p.sigWebsite)}</a></div>`);
      if (contactLines.length) info += `<div style="font-size:12px;color:${muted};line-height:1.8;">${contactLines.join('')}</div>`;

      return `<table cellpadding="0" cellspacing="0" border="0" style="font-family:${ff};padding:12px 0;"><tr>
        <td style="vertical-align:top;padding-right:14px;">${photoHtml}</td>
        <td style="vertical-align:top;">${info}</td>
      </tr></table>`;
    }

    case 'html': {
      const r = p.htmlBorderRadius || 0;
      const wrapper = r > 0 ? `border-radius:${r}px;overflow:hidden;` : '';
      return wrapper ? `<div style="${wrapper}">${p.content || ''}</div>` : (p.content || '');
    }

    default:
      return '';
  }
}

function renderRow(row: Row, contentWidth: number, fontFamily: string): string {
  const colWidths = row.columns.map((c) => Math.round((c.span / 12) * 100));
  const bgStyle = row.backgroundColor ? `background-color:${row.backgroundColor};` : '';
  const padding = `padding:${row.paddingTop ?? 16}px ${row.paddingRight ?? 24}px ${row.paddingBottom ?? 16}px ${row.paddingLeft ?? 24}px;`;

  const cells = row.columns
    .map((col, i) => {
      const blocks = col.blocks.map((b) => renderBlock(b, fontFamily)).join('');
      return `<td style="width:${colWidths[i]}%;vertical-align:top;padding:0;" valign="top">${blocks || '<div style="min-height:20px;"></div>'}</td>`;
    })
    .join('');

  return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="${bgStyle}${padding}"><tr>${cells}</tr></table>`;
}

export function renderToHtml(template: EmailTemplateData): string {
  const g = template.globalStyles;
  const rows = template.rows.map((r) => renderRow(r, g.contentWidth, g.fontFamily)).join('');

  const borderStyle = (g.contentBorderWidth ?? 0) > 0
    ? `border:${g.contentBorderWidth}px solid ${g.contentBorderColor || '#e0e0e0'};`
    : '';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600;700&family=Raleway:wght@300;400;500;600;700&display=swap" rel="stylesheet" />
</head>
<body style="margin:0;padding:0;background-color:${g.backgroundColor};font-family:${g.fontFamily};">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${g.backgroundColor};">
<tr><td align="center" style="padding:24px 16px;">
  <table width="${g.contentWidth}" cellpadding="0" cellspacing="0" border="0" style="max-width:${g.contentWidth}px;width:100%;background-color:${g.contentBackgroundColor};border-radius:${g.borderRadius}px;${borderStyle}overflow:hidden;">
  <tr><td>${rows}</td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}
