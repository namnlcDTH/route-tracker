import type { ParsedStop } from '@/lib/types';

export const FIXTURE_SHORT_URL = 'https://maps.app.goo.gl/VwHYsgi3VkJEBJX4A';

export const FIXTURE_EXPANDED_URL =
  'https://maps.google.com/?geocode=FZdyngAdx1NiBinfc4kq0XF1MTHTDwRHL0_jaQ%3D%3D;FXLPpQAdzzxpBimPPLJ_AE10MTEStGpvuBBkOA%3D%3D;FVCeqQAd1FRyBimLSU5iAJl2MTEmSvVE7Uw7Gg%3D%3D;Ffn6rgAdc3t8Bg%3D%3D;FYRFtQAdyLOABilVi8HMf-1wMTF7GaauBeH2jg%3D%3D;FdQL1QAdI6N5BikhOZrNJt1uMTGSSZ1QwH4cOw%3D%3D&daddr=Tr%E1%BA%A1m+D%E1%BB%ABng+Ngh%E1%BB%89+FUTA,+Xu%C3%A2n+H%C3%B2a,+%C4%90%E1%BB%93ng+Nai++to:4584+GJ+Tr%E1%BA%A1m+D%E1%BB%ABng+ngh%E1%BB%89+TTC+V%C4%A9nh+H%E1%BA%A3o+-+Phan+Thi%E1%BA%BFt,+H%C3%A0m+Thu%E1%BA%ADn+B%E1%BA%AFc,+L%C3%A2m+%C4%90%E1%BB%93ng++to:11.4675130,108.8213630+to:%C4%90i%E1%BB%83m+d%E1%BB%ABng+Tr%E1%BA%A1i+C%C3%A1,+H%C3%B2a+S%C6%A1n,+Nam+Cam+Ranh,+Kh%C3%A1nh+H%C3%B2a+to:989+Quang+Trung,+An+B%C3%ACnh,+Gia+Lai&saddr=94+Ti%E1%BB%81n+C%E1%BA%A3ng,+R%E1%BA%A1ch+D%E1%BB%ABa,+H%E1%BB%93+Ch%C3%AD+Minh&dirflg=d&ftid=0x317571d12a8973df:0x69e34f2f47040fd3;0x316edd26cd9a3921:0x3b1c7ec0509d4992&lucs=,94231188,100821555,47071704,94218641,100849091,100838877,121816461,100798797,100848091,100849755&g_ep=CAISEjI2LjQ3LjEuMDIyMzQ3NTAzMBgAILq3CyphLDk0MjMxMTg4LDEwMDgyMTU1NSw0NzA3MTcwNCw5NDIxODY0MSwxMDA4NDkwOTEsMTAwODM4ODc3LDEyMTgxNjQ2MSwxMDA3OTg3OTcsMTAwODQ4MDkxLDEwMDg0OTc1NUICVk4%3D&skid=2bb62ed4-e8d3-48c4-a6a8-695b4201896e';

/** Các phần tử geocode đã URL-decode, theo thứ tự điểm */
export const FIXTURE_GEOCODE_ENTRIES = [
  'FZdyngAdx1NiBinfc4kq0XF1MTHTDwRHL0_jaQ==',
  'FXLPpQAdzzxpBimPPLJ_AE10MTEStGpvuBBkOA==',
  'FVCeqQAd1FRyBimLSU5iAJl2MTEmSvVE7Uw7Gg==',
  'Ffn6rgAdc3t8Bg==',
  'FYRFtQAdyLOABilVi8HMf-1wMTF7GaauBeH2jg==',
  'FdQL1QAdI6N5BikhOZrNJt1uMTGSSZ1QwH4cOw==',
];

export const EXPECTED_STOPS: ParsedStop[] = [
  { name: '94 Tiền Cảng, Rạch Dừa, Hồ Chí Minh', lat: 10.384023, lng: 107.107271 },
  { name: 'Trạm Dừng Nghỉ FUTA, Xuân Hòa, Đồng Nai', lat: 10.866546, lng: 107.560143 },
  {
    name: '4584 GJ Trạm Dừng nghỉ TTC Vĩnh Hảo - Phan Thiết, Hàm Thuận Bắc, Lâm Đồng',
    lat: 11.116112,
    lng: 108.156116,
  },
  { name: '11.4675130,108.8213630', lat: 11.467513, lng: 108.821363 },
  { name: 'Điểm dừng Trại Cá, Hòa Sơn, Nam Cam Ranh, Khánh Hòa', lat: 11.879812, lng: 109.097928 },
  { name: '989 Quang Trung, An Bình, Gia Lai', lat: 13.962196, lng: 108.634915 },
];

/** Link dạng path tự dựng: điểm 2 là ghim toạ độ nên không có cặp !1d/!2d */
export const FIXTURE_PATH_URL =
  'https://www.google.com/maps/dir/Ch%E1%BB%A3+B%E1%BA%BFn+Th%C3%A0nh/10.1,106.2/Nha+Trang/@11,107,8z/data=!4m14!4m13!1m5!1m1!1s0x1:0x2!2m2!1d106.698!2d10.772!1m0!1m5!1m1!1s0x3:0x4!2m2!1d109.19!2d12.24!3e0';
