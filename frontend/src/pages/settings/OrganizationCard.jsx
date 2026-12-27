import { useRef } from "react";
import toast from "react-hot-toast";
import { FiUpload, FiTrash2 } from "react-icons/fi";
import OrganizationLogo from "../../components/common/OrganizationLogo";
import {
  useWorkspace,
  useUploadOrganizationLogoMutation,
  useRemoveOrganizationLogoMutation,
} from "../../features/organization/organizationApi";
import { Button, Row, Section } from "./ui";

const TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_BYTES = 2 * 1024 * 1024;

// Admins only (the server enforces it too): the image shown at the top of everyone's sidebar
const OrganizationCard = () => {
  const { name, logoUrl } = useWorkspace();
  const [upload, { isLoading: uploading }] = useUploadOrganizationLogoMutation();
  const [remove, { isLoading: removing }] = useRemoveOrganizationLogoMutation();
  const input = useRef(null);
  const busy = uploading || removing;

  const handlePick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // so the same file can be picked again
    if (!file) return;
    if (!TYPES.includes(file.type)) return toast.error("Use a PNG, JPG or WEBP image");
    if (file.size > MAX_BYTES) return toast.error("Image must be 2 MB or smaller");
    try {
      await upload(file).unwrap();
      toast.success("Organization image updated");
    } catch (err) {
      toast.error(err?.data?.message || "Could not upload the image");
    }
  };

  const handleRemove = async () => {
    try {
      await remove().unwrap();
      toast.success("Organization image removed");
    } catch (err) {
      toast.error(err?.data?.message || "Could not remove the image");
    }
  };

  return (
    <Section title="Organization" description="Shown at the top of the sidebar for everyone in your company.">
      <Row label="Logo" hint="PNG, JPG or WEBP, up to 2 MB. A square image works best.">
        <OrganizationLogo url={logoUrl} name={name} className="w-14 h-14 text-base" />
        <Button variant="primary" disabled={busy} onClick={() => input.current?.click()}>
          <FiUpload size={13} />
          {uploading ? "Uploading..." : logoUrl ? "Change image" : "Upload image"}
        </Button>
        {logoUrl && (
          <Button disabled={busy} onClick={handleRemove}>
            <FiTrash2 size={13} />
            Remove
          </Button>
        )}
        <input ref={input} type="file" accept={TYPES.join(",")} onChange={handlePick} className="hidden" />
      </Row>
      <Row label="Company name" hint="The name your company was registered with.">
        <span className="text-[13px] font-bold break-words">{name}</span>
      </Row>
    </Section>
  );
};

export default OrganizationCard;
