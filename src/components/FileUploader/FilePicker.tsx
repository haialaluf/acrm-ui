import React from "react";
import type { UploadProps } from "antd";
import { Upload } from "antd";
import { useTranslation } from "@/hooks/useTranslation";
import useBoundStore from "@/stores/useBoundStore";
import { type FileDraft } from "@/stores/chatSlice";
import { UploadOutlined } from "@ant-design/icons";
import styles from "./FilePicker.module.css";

const { Dragger } = Upload;

type Props = {
  setHovering: (value: React.SetStateAction<boolean>) => void;
};

/**
 * Component that allows dropping files on the chat area
 * @returns
 */
const FilePicker = (pickerProps: Props) => {
  const { setHovering } = pickerProps;
  const { translate: t } = useTranslation();
  const activeThreadKey = useBoundStore((store) => store.ui.activeThreadKey);

  const drafts = useBoundStore((store) =>
    store.chat.fileDrafts.get(store.ui.activeThreadKey || ""),
  );

  const textDraft = useBoundStore((store) =>
    store.chat.textDrafts.get(store.ui.activeThreadKey || ""),
  );

  const setThreadFileDrafts = useBoundStore(
    (store) => store.chat.setThreadFileDrafts,
  );
  const setFileDrafts = (fileDrafts: FileDraft[]) =>
    setThreadFileDrafts(activeThreadKey || "", fileDrafts);

  const props: UploadProps = {
    name: "file",
    multiple: true,
    // Files wait as drafts until the message is sent.
    beforeUpload: () => false,
    showUploadList: false,
    onDrop(e) {
      setHovering(false);
      const files = e.dataTransfer.files;

      if (!files) {
        return;
      }

      const newDrafts = Array.from(files).map<FileDraft>((file) => ({ file }));

      if (drafts?.length) {
        setFileDrafts(drafts.concat(newDrafts));
      } else {
        newDrafts[0].caption = textDraft;
        setFileDrafts(newDrafts);
      }
    },
  };

  return (
    activeThreadKey && (
      <div
        className={`${styles.dragger} z-40 absolute h-full w-full p-4 bg-background`}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setHovering(false);
          }
        }}
      >
        <Dragger {...props} className={styles.dragArea}>
          <p className="ant-upload-drag-icon">
            <UploadOutlined />
          </p>
          <p className="ant-upload-text">{t("Drop the file here")}</p>
        </Dragger>
      </div>
    )
  );
};

export default FilePicker;
