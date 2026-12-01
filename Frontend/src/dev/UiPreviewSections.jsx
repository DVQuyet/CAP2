// Các phần của trang xem thử bộ ui-* (K3): mỗi thành phần ở mọi trạng thái. Chỉ dùng cho dev, không vào bản build.
// Rê / nhấn / focus được ép bằng class pv-* (UiPreview.css) vì không thể rê chuột thật trong ảnh chụp.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Badge, Button, Chip, Field, IconButton, Input, Modal, Select, Skeleton, SkeletonStatus, Tabs, Textarea, Tooltip, useToast,
} from "../shared/components/ui";
import { useConfirm } from "../shared/components/confirmContext";
import { useTranslation } from "react-i18next";

const VARIANTS = ["primary", "secondary", "ghost", "danger", "gold"];
const SIZES = ["sm", "md", "lg"];
const STATES = [
  ["Thường", {}],
  ["Rê", { className: "pv-hover" }],
  ["Nhấn", { className: "pv-press" }],
  ["Focus", { className: "pv-focus" }],
  ["Vô hiệu", { disabled: true }],
  ["Đang chạy", { busy: true }],
];

function Block({ title, note, children }) {
  return (
    <section className="pv-block">
      <h2 className="pv-h2">{title}</h2>
      {note ? <p className="pv-note">{note}</p> : null}
      {children}
    </section>
  );
}

function Labeled({ label, children }) {
  return (
    <div className="pv-cell">
      <span className="pv-label">{label}</span>
      {children}
    </div>
  );
}

export function ButtonsSection() {
  const [pressed, setPressed] = useState(true);
  return (
    <>
      <Block title="Button · 5 biến thể × 6 trạng thái (cỡ md)">
        {VARIANTS.map((variant) => (
          <div key={variant} className="pv-row">
            {STATES.map(([label, props]) => (
              <Labeled key={label} label={`${variant} · ${label}`}>
                <Button variant={variant} {...props}>Lưu</Button>
              </Labeled>
            ))}
          </div>
        ))}
        <div className="pv-row">
          <Labeled label="danger đặc (xác nhận)"><Button variant="danger" solid>Xóa vĩnh viễn</Button></Labeled>
          <Labeled label="danger đặc · đang chạy"><Button variant="danger" solid busy>Xóa vĩnh viễn</Button></Labeled>
          <Labeled label="có biểu tượng"><Button variant="primary" icon="add">Thêm người</Button></Labeled>
          <Labeled label="bật/tắt (aria-pressed)"><Button variant="ghost" pressed={pressed} onClick={() => setPressed(!pressed)} icon="star">Yêu thích</Button></Labeled>
        </div>
      </Block>
      <Block title="Button · ba cỡ (36 / 42 / 48px, vùng chạm ≥40px)">
        {VARIANTS.map((variant) => (
          <div key={variant} className="pv-row pv-row--center">
            {SIZES.map((size) => (
              <Labeled key={size} label={`${variant} · ${size}`}><Button variant={variant} size={size}>Xác nhận</Button></Labeled>
            ))}
          </div>
        ))}
      </Block>
      <Block title="IconButton · ghost mặc định, ba cỡ, đủ trạng thái">
        <div className="pv-row pv-row--center">
          {SIZES.map((size) => (
            <Labeled key={size} label={size}><IconButton icon="content_copy" label="Sao chép năm sinh" size={size} /></Labeled>
          ))}
          {STATES.slice(1).map(([label, props]) => (
            <Labeled key={label} label={label}><IconButton icon="edit" label="Sửa" {...props} /></Labeled>
          ))}
          <Labeled label="primary"><IconButton icon="send" label="Gửi" variant="primary" /></Labeled>
        </div>
      </Block>
    </>
  );
}

export function FieldsSection() {
  return (
    <>
      <Block title="Field + Input · thường, gợi ý, lỗi, bắt buộc">
        <div className="pv-grid">
          <Field label="Họ và tên" hint="Như trên giấy khai sinh"><Input placeholder="Nguyễn Văn Hòa" /></Field>
          <Field label="Năm sinh" required error="Năm sinh phải từ 1800 đến nay"><Input defaultValue="1758" inputMode="numeric" /></Field>
          <Field label="Nơi sinh" hint="Không bắt buộc"><Input className="pv-hover" defaultValue="Hà Tĩnh" /></Field>
          <Field label="Điện thoại"><Input className="pv-focus" defaultValue="0912 345 678" /></Field>
          <Field label="Email" error="Email chưa đúng định dạng"><Input className="pv-focus" defaultValue="khong-dung" /></Field>
          <Field label="Quê quán" hint="Không sửa được"><Input disabled defaultValue="Nghệ An" /></Field>
          <Field label="Ghi chú ngắn" busy hint="Đang lưu thay đổi"><Input defaultValue="Đang lưu…" /></Field>
        </div>
      </Block>
      <Block title="Input · ba cỡ">
        <div className="pv-grid">
          {SIZES.map((size) => <Field key={size} label={`Cỡ ${size}`}><Input size={size} placeholder="Gõ để thử" /></Field>)}
        </div>
      </Block>
      <Block title="Select và Textarea">
        <div className="pv-grid">
          <Field label="Đời" hint="Chọn đời trong dòng họ">
            <Select defaultValue="4"><option value="3">Đời 3</option><option value="4">Đời 4</option><option value="5">Đời 5</option></Select>
          </Field>
          <Field label="Giới tính" error="Vui lòng chọn"><Select defaultValue=""><option value="" disabled>Chọn…</option><option>Nam</option><option>Nữ</option></Select></Field>
          <Field label="Quan hệ"><Select disabled defaultValue="1"><option value="1">Con trai</option></Select></Field>
          <Field label="Tiểu sử" hint="Có thể kéo giãn"><Textarea rows={3} defaultValue="Sinh năm 1958 tại Hà Tĩnh, làm nghề dạy học." /></Field>
          <Field label="Ghi chú" error="Ghi chú quá dài"><Textarea rows={2} defaultValue="Nội dung lỗi" /></Field>
          <Field label="Lịch sử" busy><Textarea rows={2} defaultValue="Đang lưu…" /></Field>
        </div>
      </Block>
    </>
  );
}

export function ChipsSection() {
  return (
    <>
      <Block title="Chip · thường, rê, nhấn, focus, đã chọn, vô hiệu, đang chạy">
        <div className="pv-row">
          <Labeled label="Thường"><Chip label="Ông nội của tôi" /></Labeled>
          <Labeled label="Rê"><Chip className="pv-hover" label="Ông nội của tôi" /></Labeled>
          <Labeled label="Nhấn"><Chip className="pv-press" label="Ông nội của tôi" /></Labeled>
          <Labeled label="Focus"><Chip className="pv-focus" label="Ông nội của tôi" /></Labeled>
          <Labeled label="Đã chọn"><Chip selected label="Chi nhánh Hà Tĩnh" /></Labeled>
          <Labeled label="Đã chọn · rê"><Chip selected className="pv-hover" label="Chi nhánh Hà Tĩnh" /></Labeled>
          <Labeled label="Vô hiệu"><Chip disabled label="Chưa có dữ liệu" /></Labeled>
          <Labeled label="Đang chạy"><Chip busy label="Đang hỏi…" /></Labeled>
        </div>
      </Block>
      <Block title="Chip hỏi lại (khối, có năm và đời để phân biệt) · tên dài">
        <div className="pv-stack">
          <Chip block label="Nguyễn Văn Hòa" hint="1958 · đời 4" />
          <Chip block label="Nguyễn Thị Hoà" hint="1984 · đời 5" />
          <Chip block icon="person" label="Nguyễn Hoàng Thiên Phúc Bảo Châu Gia Huy Nam Anh" hint="2012 · đời 6" />
        </div>
      </Block>
      <Block title="Badge · các tông và trạng thái">
        <div className="pv-row">
          <Badge>Trung tính</Badge>
          <Badge tone="info">Thông tin</Badge>
          <Badge tone="success" icon="check_circle">Đã duyệt</Badge>
          <Badge tone="warning" icon="schedule">Chờ duyệt</Badge>
          <Badge tone="error" icon="error">Bị từ chối</Badge>
          <Badge busy>Đang cập nhật</Badge>
          <Badge>Không khả dụng</Badge>
        </div>
      </Block>
    </>
  );
}

const TAB_ITEMS = [
  { id: "info", label: "Thông tin", content: <p className="pv-p">Năm sinh 1958 · Đời 4 · Chi nhánh Hà Tĩnh.</p> },
  { id: "family", label: "Gia đình", badge: 5, content: <p className="pv-p">Vợ, con, anh chị em.</p> },
  { id: "story", label: "Tiểu sử", disabled: true, content: null },
  { id: "photos", label: "Ảnh", badge: 12, content: <p className="pv-p">Ảnh tư liệu.</p> },
  { id: "docs", label: "Tư liệu dòng họ", content: <p className="pv-p">Gia phả, sắc phong.</p> },
];

export function NavSection() {
  return (
    <>
      <Block title="Tabs · tab chọn, rê (ép), vô hiệu, cuộn ngang khi chật" note="Dùng ← → Home End; tab vô hiệu bị bỏ qua.">
        <Tabs label="Hồ sơ" items={TAB_ITEMS} defaultValue="family" />
        <div className="pv-gap" />
        <Tabs label="Đang tải" items={TAB_ITEMS.slice(0, 2).map((item) => ({ ...item, content: <><SkeletonStatus /><Skeleton lines={3} /></> }))} busy />
      </Block>
      <Block title="Tooltip · ép hiện để chụp ảnh">
        <div className="pv-row pv-row--tooltip">
          <Tooltip content="Sao chép năm sinh" open><IconButton icon="content_copy" label="Sao chép năm sinh" /></Tooltip>
          <Tooltip content="Xem nhanh hồ sơ" open placement="bottom"><Button variant="secondary">Nguyễn Văn Hòa</Button></Tooltip>
          <Tooltip content="Chỉ hiện khi rê hoặc focus (thử bằng bàn phím)"><Button variant="ghost">Thử rê / Tab</Button></Tooltip>
        </div>
      </Block>
      <Block title="Skeleton · dòng, hình tròn, khối, trong thẻ">
        <div className="pv-card" aria-busy="true">
          <SkeletonStatus />
          <div className="pv-row pv-row--center">
            <Skeleton shape="circle" width={48} height={48} />
            <div className="pv-grow"><Skeleton width="50%" height={16} /><div className="pv-gap" /><Skeleton lines={2} /></div>
          </div>
          <div className="pv-gap" />
          <Skeleton shape="block" height={72} />
        </div>
      </Block>
    </>
  );
}

export function ToastSection() {
  const toast = useToast();
  useEffect(() => {
    toast.success("Đã sao chép năm sinh", { duration: 0 });
    toast.info("Đang lưu thay đổi…", { busy: true });
    toast.warning("Bản nháp chưa lưu sẽ mất sau 5 phút", { duration: 0 });
    toast.error("Không thể lưu thay đổi. Kiểm tra mạng rồi thử lại.", { action: { label: "Thử lại", onClick: () => {}, keepOpen: true } });
  }, [toast]);
  return (
    <Block title="Toast · thành công, đang chạy, cảnh báo, lỗi có hành động" note="Hiện ở góc dưới (điện thoại: sát lề, tránh vùng an toàn).">
      <p className="pv-p">Bốn thông báo được phát khi tải trang; lỗi nằm trong vùng role=alert.</p>
    </Block>
  );
}

function ProfileForm({ busy }) {
  return (
    <div className="pv-stack">
      <Field label="Họ và tên" required><Input defaultValue="Nguyễn Văn Hòa" /></Field>
      <Field label="Năm sinh" error={busy ? undefined : "Năm sinh phải từ 1800 đến nay"}><Input defaultValue="1758" /></Field>
      <Field label="Tiểu sử"><Textarea rows={3} defaultValue="Sinh năm 1958 tại Hà Tĩnh." /></Field>
    </div>
  );
}

export function ModalSection({ kind }) {
  const confirm = useConfirm();
  const { t } = useTranslation(), cancelRef = useRef(null);
  const [open, setOpen] = useState(kind === "modal");
  const askDelete = useCallback(() => confirm({ title: t("uiPreview.confirmTitle"), message: t("uiPreview.confirmMessage"), confirmText: t("common.delete"), cancelText: t("uiPreview.keep"), tone: "danger" }), [confirm, t]);
  useEffect(() => { if (kind === "confirm") askDelete(); }, [kind, askDelete]);
  return (
    <>
      <Block title={kind === "confirm" ? t("uiPreview.confirmHeading") : "Modal · tiêu đề serif gạch vàng, thân cuộn, chân nút"}>
        <p className="pv-p">{t("uiPreview.dialogHelp")}</p>
        <Button variant="secondary" onClick={kind === "confirm" ? askDelete : () => setOpen(true)}>{t("uiPreview.reopen")}</Button>
      </Block>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Sửa thông tin cá nhân"
        description="Thay đổi sẽ hiện cho thành viên có quyền xem."
        initialFocusRef={cancelRef}
        footer={(
          <>
            <Button ref={cancelRef} variant="secondary" onClick={() => setOpen(false)}>Hủy</Button>
            <Button variant="primary" onClick={() => setOpen(false)}>Lưu</Button>
          </>
        )}
      >
        <ProfileForm />
      </Modal>
    </>
  );
}
