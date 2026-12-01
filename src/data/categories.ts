import type { Category, Kind } from '../types'

// Danh mục: 14 nhóm lớn cho Chi, Thu giữ theo file Sheet.
// Dấu ✱ trong ghi chú = dòng đang có trong tab "Thu chi hàng tháng" của bạn (giữ nguyên id để số cũ không đổi).
// Mục nào nằm dưới Chi thì là chi, tên chỉ là cách ghi vắn tắt.

const chi = (id: string, name: string, parentId: string | null, extra: Partial<Category> = {}): Category => ({
  id,
  name,
  kind: 'chi',
  parentId,
  ...extra,
})
const thu = (id: string, name: string, parentId: string | null, extra: Partial<Category> = {}): Category => ({
  id,
  name,
  kind: 'thu',
  parentId,
  ...extra,
})

export const CATEGORIES: Category[] = [
  // ===== THU =====
  thu('thu-luong', 'Tiền lương', null), // ✱
  thu('g-thu-giatla', 'Doanh thu giặt là', null, { container: true }),
  thu('thu-giatla', 'Doanh thu giặt là', 'g-thu-giatla'),
  // "Tiền kinh doanh" của các tháng trước chính là doanh thu giặt là. Giữ mã cũ để không phải sửa khoản đã ghi.
  thu('thu-kinhdoanh', 'Doanh thu giặt là (số cũ)', 'g-thu-giatla', { archived: true }), // ✱
  thu('g-thu-dropship', 'Doanh thu dropship', null, { container: true }),
  thu('thu-dropship', 'Doanh thu dropship', 'g-thu-dropship'),

  thu('thu-phong', 'Tiền phòng', null), // ✱
  thu('thu-phong-t2', 'Tầng 2', 'thu-phong'),
  thu('thu-phong-t3', 'Tầng 3', 'thu-phong'),
  thu('thu-phong-t4', 'Tầng 4', 'thu-phong'),

  thu('thu-dv', 'Tiền phí dịch vụ', null), // ✱
  thu('thu-dv-t2', 'Tầng 2', 'thu-dv'),
  thu('thu-dv-t3', 'Tầng 3', 'thu-dv'),
  thu('thu-dv-t4', 'Tầng 4', 'thu-dv'),

  // Hiển thị suy ra từ khoản thấu chi (không chọn khi nhập, không lưu thành giao dịch).
  thu('thu-vay-thauchi', 'Vay thấu chi', null, { archived: true }),

  thu('g-thu-khac', 'Thu khác', null, { container: true }),
  thu('thu-lai', 'Lãi, hoàn tiền', 'g-thu-khac'),
  thu('thu-bando', 'Bán đồ cũ', 'g-thu-khac'),
  thu('thu-duocbieu', 'Được biếu, được mừng', 'g-thu-khac'),

  // Chỗ tạm cho mục chưa biết xếp vào đâu (tương tự "Chưa phân loại" bên Chi).
  thu('thu-phatsinh', 'Chưa phân loại', null, { container: true }),

  // ===== CHI =====
  // 0. Chi tiêu cho bố mẹ và cho vợ con: hai mục lớn riêng (khớp BangThang trên Google Sheet)
  chi('chi-angd', 'Chi tiêu bố mẹ', null), // ✱ tiền ăn gia đình
  // 1. Chi tiêu vợ con, gồm cả các khoản ăn uống
  chi('g-chi-vocon', 'Chi tiêu vợ con', null, { container: true }),
  chi('chi-ancon', 'Chi tiêu vợ con (chung)', 'g-chi-vocon'), // ✱ tiền ăn cho con
  chi('chi-dicho', 'Đi chợ, siêu thị (cá nhân)', 'g-chi-vocon'),
  chi('chi-cafe', 'Cà phê, trà sữa', 'g-chi-vocon'),
  chi('chi-anngoai', 'Ăn ngoài, giao đồ ăn', 'g-chi-vocon'),
  chi('chi-tra-thauchi', 'Trả gốc thấu chi', null, { archived: true }),

  // 2. Nhà ở
  chi('g-chi-nhao', 'Nhà ở', null, { container: true }),
  chi('chi-gopnha', 'Tiền trả góp nhà', 'g-chi-nhao'), // ✱
  chi('chi-suanha', 'Sửa chữa, bảo trì nhà', 'g-chi-nhao'),
  chi('chi-giadung', 'Đồ gia dụng, nội thất', 'g-chi-nhao'),

  // 3. Điện nước, tiện ích
  chi('g-chi-tienich', 'Điện nước, tiện ích', null, { container: true }),
  chi('chi-dien', 'Điện', 'g-chi-tienich'), // ✱ nhóm
  chi('chi-dien-tien', 'Tiền điện', 'chi-dien'), // ✱
  chi('chi-dien-3pha', 'Tiền điện 3 pha', 'chi-dien'), // ✱
  chi('chi-nuoc', 'Nước', 'g-chi-tienich'), // ✱ nhóm
  chi('chi-nuoc-tien', 'Tiền nước', 'chi-nuoc'), // ✱
  chi('chi-internet', 'Tiền internet', 'g-chi-tienich'), // ✱
  chi('chi-truyenhinh', 'Tiền truyền hình', 'g-chi-tienich'), // ✱
  chi('chi-dienthoai', 'Cước điện thoại', 'g-chi-tienich'),
  chi('chi-gas', 'Gas, rác', 'g-chi-tienich'),

  // 4. Chi tiêu bản thân: chi tiêu hàng ngày và đi lại
  chi('g-chi-dichuyen', 'Chi tiêu bản thân', null, { container: true }),
  chi('chi-hangngay', 'Chi tiêu hàng ngày', 'g-chi-dichuyen'),
  chi('chi-xang', 'Xăng xe', 'g-chi-dichuyen'),
  chi('chi-guixe', 'Gửi xe, cầu đường', 'g-chi-dichuyen'),
  chi('chi-taxi', 'Taxi, Grab', 'g-chi-dichuyen'),
  chi('chi-suaxe', 'Sửa, bảo dưỡng xe', 'g-chi-dichuyen'),
  chi('chi-ve', 'Vé tàu xe, máy bay', 'g-chi-dichuyen'),

  // 5. Mua sắm
  chi('g-chi-muasam', 'Mua sắm', null, { container: true }),
  chi('chi-quanao', 'Quần áo, giày dép', 'g-chi-muasam'),
  chi('chi-canhan', 'Đồ dùng cá nhân, mỹ phẩm', 'g-chi-muasam'),
  chi('chi-dientu', 'Đồ điện tử, phụ kiện', 'g-chi-muasam'),

  // 6. Con cái
  chi('g-chi-concai', 'Con cái', null, { container: true }),
  chi('chi-hocphi', 'Học phí, trường lớp', 'g-chi-concai'),
  chi('chi-suabim', 'Sữa, bỉm', 'g-chi-concai'),
  chi('chi-dochoi', 'Đồ chơi, đồ dùng cho con', 'g-chi-concai'),

  // 7. Sức khỏe, làm đẹp
  chi('g-chi-suckhoe', 'Sức khỏe, làm đẹp', null, { container: true }),
  chi('chi-khambenh', 'Khám chữa bệnh', 'g-chi-suckhoe'),
  chi('chi-thuoc', 'Thuốc', 'g-chi-suckhoe'),
  chi('chi-thethao', 'Thể thao', 'g-chi-suckhoe'),
  chi('chi-lamdep', 'Cắt tóc, spa', 'g-chi-suckhoe'),

  // 8. Bảo hiểm (một mục, đứng riêng)
  chi('chi-baohiem', 'Tiền bảo hiểm', null), // ✱

  // 10. Giải trí, du lịch
  chi('g-chi-giaitri', 'Giải trí, du lịch', null, { container: true }),
  chi('chi-dulich', 'Tiền đi du lịch', 'g-chi-giaitri'), // ✱
  chi('chi-phim', 'Xem phim, vui chơi', 'g-chi-giaitri'),
  chi('chi-thuebao', 'Thuê bao số', 'g-chi-giaitri'),

  // 11. Quan hệ, hiếu hỉ
  chi('g-chi-quanhe', 'Quan hệ, hiếu hỉ', null, { container: true }),
  chi('chi-muncuoi', 'Mừng cưới', 'g-chi-quanhe'),
  chi('chi-phungvieng', 'Phúng viếng', 'g-chi-quanhe'),
  chi('chi-bieu', 'Biếu bố mẹ', 'g-chi-quanhe'),
  chi('chi-qua', 'Quà tặng', 'g-chi-quanhe'),
  chi('chi-tuthien', 'Từ thiện', 'g-chi-quanhe'),

  // 12. Ba mảng kinh doanh, mỗi mảng một nhóm lớn riêng
  chi('g-chi-thuenha', 'Cho thuê nhà', null, { container: true }),
  chi('chi-thue-kd', 'Thuế cho thuê nhà', 'g-chi-thuenha'), // ✱
  chi('chi-cp-thuenha', 'Chi phí cho thuê nhà', 'g-chi-thuenha'),

  chi('g-chi-giatla', 'Giặt là', null, { container: true }),
  chi('chi-nuoc-giatla', 'Nguyên vật liệu giặt là', 'g-chi-giatla'),
  chi('chi-cp-giatla', 'Chi phí giặt là', 'g-chi-giatla'),

  chi('g-chi-dropship', 'Đầu tư dropship', null, { container: true }),
  chi('chi-dautu', 'Đầu tư dropship', 'g-chi-dropship'), // ✱
  // Học tập là để làm dropship nên tính vào đầu tư dropship.
  chi('chi-hoctap', 'Tiền học tập', 'g-chi-dropship'), // ✱
  chi('chi-sach', 'Sách, tài liệu', 'g-chi-dropship'),
  chi('chi-phanmem', 'Phần mềm, ứng dụng', 'g-chi-dropship'),

  // Biếu xén, quan hệ với cơ quan chức năng: đứng riêng, không thuộc mảng nào
  chi('chi-tiepkhach', 'Tiền tiếp chính quyền', null), // ✱

  // Mục cũ gộp chung: không chọn được nữa, khoản cũ nằm ở đây phải chọn lại
  chi('g-chi-kinhdoanh', 'Kinh doanh (số cũ, chưa tách)', null, { container: true }),
  chi('chi-kd-khac', 'Chi phí kinh doanh khác', 'g-chi-kinhdoanh', { archived: true }),

  // 13. Tài chính, nợ
  chi('g-chi-taichinh', 'Tài chính, nợ', null, { container: true }),
  chi('chi-gopbd', 'Tiền trả góp / bảo dưỡng', 'g-chi-taichinh'), // ✱
  chi('chi-thedao', 'Tiền trả thẻ ngoài đáo', 'g-chi-taichinh'), // ✱
  chi('chi-the-tech', 'Thẻ Tech', 'chi-thedao', { archived: true }),
  chi('chi-the-shinhan', 'Thẻ Shinhan', 'chi-thedao', { archived: true }),
  chi('chi-the-woori', 'Thẻ Woori Bank', 'chi-thedao', { archived: true }),
  chi('chi-tranno', 'Trả nợ', 'g-chi-taichinh'),
  chi('chi-phinh', 'Phí ngân hàng, lãi', 'g-chi-taichinh'),

  // 14. Chưa phân loại: chỗ tạm cho mục app tự tạo mà chưa biết xếp vào nhóm nào
  chi('chi-phatsinh', 'Chưa phân loại', null, { container: true }),
]

/** Nhóm đã gộp: mục tự tạo từng nằm trong đó chuyển sang nhóm mới. */
const MERGED_GROUPS: Record<string, string> = { 'g-chi-anuong': 'g-chi-vocon', 'g-chi-hoctap': 'g-chi-dropship' }

/**
 * Danh mục đang dùng: danh mục của bản app (nhóm, tên, cách xếp luôn lấy theo code)
 * cộng danh mục tự tạo lưu trong máy, đã đưa về đúng nhóm sau khi gộp.
 */
export function mergeCategories(stored: Category[]): Category[] {
  const seeded = new Set(CATEGORIES.map((c) => c.id))
  const own = stored
    .filter((c) => !seeded.has(c.id) && !(c.id in MERGED_GROUPS))
    .map((c) => {
      // Nhóm "Lộc ngoài" tự tạo được gộp vào Thu khác.
      if (c.kind === 'thu' && !c.parentId && c.name.trim().toLowerCase() === 'lộc ngoài') {
        return { ...c, parentId: 'g-thu-khac' }
      }
      const moved = c.parentId ? MERGED_GROUPS[c.parentId] : undefined
      return moved ? { ...c, parentId: moved } : c
    })
  return [...CATEGORIES, ...own]
}

/** Nhóm chứa mục mới tự tạo khi chưa biết xếp vào đâu. */
export const PHATSINH: Record<Kind, string> = {
  chi: 'chi-phatsinh',
  thu: 'thu-phatsinh',
}
