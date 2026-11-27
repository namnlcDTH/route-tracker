import { RouteRibbon } from '@/components/RouteRibbon';

/** Dữ liệu mẫu cho bản xem trước: một chuyến Sài Gòn → Vũng Tàu đang chạy được nửa đường. */
const STOPS = [
  { seq: 0, atM: 0 },
  { seq: 1, atM: 38_200 },
  { seq: 2, atM: 78_100 },
  { seq: 3, atM: 96_400 },
];
const TOTAL_M = 96_400;
const DONE_M = 52_300;

/**
 * Bản xem trước màn hình người thân thấy khi mở link theo dõi (trang đăng nhập).
 * Dựng bằng chính các class của trang /t/[token] để giống thật.
 */
export function ViewerPreview() {
  return (
    <figure className="preview" aria-label="Ví dụ màn hình người thân xem chuyến đi">
      <div className="preview-screen">
        <div className="grid gap-2">
          <span className="pill is-active">Đang trên đường</span>
          <p className="display preview-title">Sài Gòn → Vũng Tàu</p>
          <p className="signal is-live">Cập nhật 12 giây trước</p>
        </div>

        <div className="eta">
          <span className="kicker">Dự kiến đến đích</span>
          <span className="eta-time num">10:48</span>
          <span className="muted text-sm">còn 44,1 km</span>
        </div>

        <div className="nextstop">
          <span className="kmpost is-next">3</span>
          <div className="min-w-0">
            <span className="kicker">Điểm tiếp theo</span>
            <p className="nextstop-name">Bà Rịa</p>
          </div>
          <span className="nextstop-eta num">10:26</span>
        </div>

        <RouteRibbon stops={STOPS} totalM={TOTAL_M} doneM={DONE_M} nextSeq={2} />
      </div>
      <figcaption className="preview-caption">Người thân mở link và thấy xe đang ở cột mốc nào, không cần đăng nhập</figcaption>
    </figure>
  );
}
