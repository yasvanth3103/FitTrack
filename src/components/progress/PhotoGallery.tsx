import { useState } from "react";
import { Camera, ChevronLeft, ChevronRight, ImageOff, Plus, Trash2 } from "lucide-react";
import type { ProgressPhoto } from "../../types";
import { useData } from "../../hooks/useData";
import { useAction } from "../../hooks/useAction";
import { useSignedUrls } from "../../hooks/useSignedUrls";
import { deletePhoto } from "../../services/photos";
import { showDate } from "../../utils/format";
import { Card, EmptyState } from "../common/ui";
import { ConfirmDialog, Modal } from "../common/Modal";
import { PhotoUpload } from "./PhotoUpload";

export function PhotoThumb({ photo, url, onClick }: { photo: ProgressPhoto; url?: string; onClick?: () => void }) {
  const [broken, setBroken] = useState(false);
  return <button type="button" className="photo-thumb" onClick={onClick} aria-label={`View photo from ${showDate(photo.taken_on)}`}>
    {url && !broken ? <img src={url} alt={photo.caption || `Progress photo ${showDate(photo.taken_on)}`} loading="lazy" onError={() => setBroken(true)}/>
      : <span className="photo-missing">{broken ? <ImageOff size={20}/> : <span className="skeleton" style={{ width: "100%", height: "100%" }}/>}</span>}
    <span className="photo-date">{showDate(photo.taken_on, "dd MMM yyyy")}</span>
  </button>;
}

export function PhotoGallery() {
  const { photos, refresh } = useData();
  const { run } = useAction();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [uploading, setUploading] = useState(false);
  const [viewIndex, setViewIndex] = useState<number | null>(null);
  const [deleting, setDeleting] = useState<ProgressPhoto | null>(null);

  const filtered = photos.filter(p => (!from || p.taken_on >= from) && (!to || p.taken_on <= to));
  const { urls, error } = useSignedUrls(filtered.map(p => p.storage_path));
  const viewing = viewIndex !== null ? filtered[viewIndex] : null;

  return <Card title="Progress photos" subtitle={`${photos.length} photo${photos.length === 1 ? "" : "s"} · private to you`}
    action={<button className="btn btn-primary" onClick={() => setUploading(true)}><Plus size={16}/> Upload photo</button>}>
    {photos.length > 0 && <div className="filter-bar">
      <label className="inline-field">From<input type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)}/></label>
      <label className="inline-field">To<input type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)}/></label>
      {(from || to) && <button className="btn btn-ghost btn-sm" onClick={() => { setFrom(""); setTo(""); }}>Clear</button>}
    </div>}
    {error && <p className="field-error" role="alert">Couldn't load images: {error}</p>}
    {filtered.length ? <div className="photo-grid">{filtered.map((p, i) => <PhotoThumb key={p.id} photo={p} url={urls[p.storage_path]} onClick={() => setViewIndex(i)}/>)}</div>
      : <EmptyState icon={Camera} title={photos.length ? "No photos in this range" : "No progress photos yet"} text={photos.length ? "Adjust the date filter." : "Photos make slow changes visible. Upload one every couple of weeks in similar lighting."}/>}

    {uploading && <PhotoUpload onClose={() => setUploading(false)}/>}
    {viewing && viewIndex !== null && <Modal title={showDate(viewing.taken_on, "EEEE, dd MMMM yyyy")} onClose={() => setViewIndex(null)} wide>
      <div className="photo-viewer">
        {urls[viewing.storage_path] ? <img src={urls[viewing.storage_path]} alt={viewing.caption || "Progress photo"}/> : <span className="photo-missing"><ImageOff size={28}/></span>}
        {filtered.length > 1 && <>
          <button className="viewer-nav prev icon-button" disabled={viewIndex === 0} onClick={() => setViewIndex(viewIndex - 1)} aria-label="Newer photo"><ChevronLeft/></button>
          <button className="viewer-nav next icon-button" disabled={viewIndex === filtered.length - 1} onClick={() => setViewIndex(viewIndex + 1)} aria-label="Older photo"><ChevronRight/></button>
        </>}
      </div>
      {viewing.caption && <p className="photo-caption">{viewing.caption}</p>}
      <div className="form-actions">
        <button className="btn btn-ghost danger-text" onClick={() => setDeleting(viewing)}><Trash2 size={15}/> Delete photo</button>
      </div>
    </Modal>}
    {deleting && <ConfirmDialog title="Delete photo?" message={<p>This permanently deletes the photo from {showDate(deleting.taken_on)}. This can't be undone.</p>}
      onCancel={() => setDeleting(null)}
      onConfirm={async () => {
        if (await run(async () => { await deletePhoto(deleting); await refresh("photos"); }, "Photo deleted.")) { setDeleting(null); setViewIndex(null); }
      }}/>}
  </Card>;
}
