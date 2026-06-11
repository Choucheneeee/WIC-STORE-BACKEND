// ─── Request body shapes for store editor endpoints ──────────────────────────

/**
 * PUT /api/store/:id/design
 * The frontend sends the full DesignSettings object nested under "designSettings".
 */
export interface UpdateDesignBody {
  designSettings: Record<string, unknown>;
}

/**
 * PUT /api/store/:id/layout
 * The frontend sends the full json_config object.
 */
export interface UpdateLayoutBody {
  json_config: Record<string, unknown>;
}

/**
 * PUT /api/store/:id/template
 * The frontend sends the template UUID to apply.
 */
export interface UpdateTemplateBody {
  template_id: string;
}

// ─── Subdomain ────────────────────────────────────────────────────────────────

export interface UpdateSubdomainBody {
  subdomain: string;
}

// ─── Store content (title, slogan, hero, about, footer, contact) ──────────────

export interface StoreContentContact {
  phone?: string;
  email?: string;
  address?: string;
}

export interface StoreContent {
  store?: {
    title?: string;
    slogan?: string;
  };
  hero?: {
    title?: string;
    subtitle?: string;
  };
  about?: {
    text?: string;
  };
  footer?: {
    text?: string;
  };
  contact?: StoreContentContact;
}

export interface UpdateContentBody {
  content: StoreContent;
}
