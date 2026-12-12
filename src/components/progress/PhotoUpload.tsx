import { useEffect, useState, type FormEvent } from "react";
import { ImagePlus } from "lucide-react";
import { useData } from "../../hooks/useData";
import { useToast } from "../../hooks/useToast";
import { errorMessage } from "../../services/client";
import { uploadPhoto } from "../../services/photos";
import { fileSize, isoDate } from "../../utils/format";
import { FormValidator, validatePhotoFile, type FieldErrors } from "../../utils/validation";
import { Field, ProgressBar } from "../common/ui";
import { Modal } from "../common/Modal";

export function PhotoUpload({ onClose }: { onClose: () => void }) {
  const { userId, refresh } = useData();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [progress, setProgress] = useState<number | null>(null);

  useEffect(() => {
    if (!file) { setPreview(""); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(f: File | undefined) {
    if (!f) return;
    const problem = validatePhotoFile(f);
    setErrors(problem ? { file: problem } : {});
    setFile(problem ? null : f);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormValidator(new FormData(e.currentTarget));
    const taken_on = v.date("taken_on", "Photo date", { notFuture: true });
    const caption = v.text("caption", { label: "Notes", max: 500 });
    if (!file) v.fail("file", "Choose an image to upload.");
    setErrors(v.errors);
    if (!v.ok || !file) return;
    setProgress(0);
    try {
      await uploadPhoto(userId, file, { taken_on, caption }, setProgress);
      await refresh("photos");
      toast.success("Progress photo uploaded.");
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
      setProgress(null);
    }
  }

  const uploading = progress !== null;
  return <Modal title="Upload progress photo" onClose={() => { if (!uploading) onClose(); }}>
    <form className="form-grid" onSubmit={submit} noValidate>
      <div className={`dropzone full ${errors.file ? "has-error" : ""}`}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); choose(e.dataTransfer.files[0]); }}>
        {preview ? <img src={preview} alt="Selected photo preview"/> : <ImagePlus size={28}/>}
        <label className="btn btn-ghost">
          {file ? "Choose a different image" : "Choose image"}
          <input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" className="sr-only" disabled={uploading} onChange={e => choose(e.target.files?.[0])}/>
        </label>
        <small>{file ? `${file.name} · ${fileSize(file.size)}` : "JPG, JPEG, PNG or WebP · max 5 MB · or drag & drop"}</small>
        {errors.file && <small className="field-error" role="alert">{errors.file}</small>}
      </div>
      <Field label="Photo date" error={errors.taken_on}><input type="date" name="taken_on" max={isoDate()} defaultValue={isoDate()} required/></Field>
      <Field label="Notes (optional)" error={errors.caption} full><textarea name="caption" rows={2} maxLength={500} placeholder="e.g. Front pose, morning, fasted"/></Field>
      {uploading && <div className="full upload-progress"><ProgressBar value={progress} label="Upload progress"/><small>{progress < 100 ? `Uploading… ${progress}%` : "Saving…"}</small></div>}
      <p className="helper full">Photos are stored in a private bucket. Only you can view them, through short-lived secure links.</p>
      <div className="form-actions full">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={uploading}>Cancel</button>
        <button type="submit" className="btn btn-primary" disabled={uploading || !file}>{uploading ? "Uploading…" : "Upload photo"}</button>
      </div>
    </form>
  </Modal>;
}
