// 시연용 초기 데이터 — 모두 가상 값(전화번호 010-0000-xxxx, 주소 000-0)이며 실제 개인정보가 아니다.
// 화면에서 바뀐 값은 store.js 가 브라우저에 저장하고, [시연 데이터 초기화]로 이 값으로 되돌린다.

// 시연용 초기 데이터 (개인정보 비식별 처리)
const SEED_CASES = [
  {
    id: 'HS-2026-1041',
    district: '동탄 북광장',
    address: '화성시 반송동 00-0 (동탄 북광장 보행자도로)',
    mapX: 68,
    mapY: 36,
    adType: '에어라이트',
    source: '고정형 AI CCTV #DT-04 (시연)',
    detectedAt: '2026-12-02 21:40',
    advertiser: '(주)가상부동산컨설팅 [샘플]',
    phone: '010-0000-1001',
    extractedText: '동탄역 초역세권 오피스텔 특별분양 / 잔여세대 선착순',
    violationRule: '옥외광고물법 제3조 및 시행령 제3조 — 풍선형 입간판의 보행로 무단 점용',
    fineAmount: 600000,
    confidence: 97.4,
    status: '미검토',
    rejectReason: ''
  },
  {
    id: 'HS-2026-1042',
    district: '향남2지구',
    address: '화성시 향남읍 행정리 000-0 (상업지구 사거리)',
    mapX: 24,
    mapY: 66,
    adType: '현수막',
    source: '관용차량 블랙박스 AI #VH-02 (시연)',
    detectedAt: '2026-12-02 21:15',
    advertiser: '가상건설분양대행 [샘플]',
    phone: '010-0000-1002',
    extractedText: '향남 신도시 대단지 아파트 모델하우스 그랜드 오픈 / 가로 8.5m',
    violationRule: '옥외광고물법 제3조 및 경기도 옥외광고물 조례 제12조 — 지정게시대 외 무단 게시(신고 검인 없음)',
    fineAmount: 450000,
    confidence: 95.8,
    status: '미검토',
    rejectReason: ''
  },
  {
    id: 'HS-2026-1043',
    district: '병점동',
    address: '화성시 병점동 000-0 (병점역 광장 앞)',
    mapX: 55,
    mapY: 26,
    adType: '현수막',
    source: '고정형 AI CCTV #BJ-01 (시연)',
    detectedAt: '2026-12-02 20:50',
    advertiser: 'OO가구할인매장 [샘플]',
    phone: '010-0000-1003',
    extractedText: '창고 대방출 최대 70% 할인 주말 특가전',
    violationRule: '옥외광고물법 제3조 및 경기도 옥외광고물 조례 제12조 — 지정게시대 외 무단 게시(신고 검인 없음)',
    fineAmount: 450000,
    confidence: 94.2,
    status: '검토중',
    rejectReason: ''
  },
  {
    id: 'HS-2026-1044',
    district: '진안동',
    address: '화성시 진안동 000-0 (중심상가 이면도로)',
    mapX: 60,
    mapY: 22,
    adType: '입간판',
    source: '단속반 모바일 촬영 (시연)',
    detectedAt: '2026-12-02 19:30',
    advertiser: '가상포차 진안점 [샘플]',
    phone: '010-0000-1004',
    extractedText: '야간 영업 개시 / 생맥주 이벤트',
    violationRule: '옥외광고물법 제3조 및 시행령 제3조 — 보행 통행을 방해하는 입간판',
    fineAmount: 250000,
    confidence: 91.5,
    status: '미검토',
    rejectReason: ''
  },
  {
    id: 'HS-2026-1045',
    district: '반월동',
    address: '화성시 반월동 000-0 (삼성전자 화성캠퍼스 인근)',
    mapX: 74,
    mapY: 18,
    adType: '현수막',
    source: '드론 순찰 AI #DR-01 (시연)',
    detectedAt: '2026-12-02 18:45',
    advertiser: '가상오피스텔조합 [샘플]',
    phone: '010-0000-1005',
    extractedText: '직주근접 프리미엄 오피스텔 선착순 동호수 지정',
    violationRule: '옥외광고물법 제3조 및 경기도 옥외광고물 조례 제12조 — 지정게시대 외 무단 게시(신고 검인 없음)',
    fineAmount: 300000,
    confidence: 96.1,
    status: '승인완료',
    rejectReason: ''
  },
  {
    id: 'HS-2026-1046',
    district: '화산동',
    address: '화성시 송산동 000-0 (화산동 행정복지센터 인근)',
    mapX: 46,
    mapY: 42,
    adType: '입간판',
    source: '관용차량 블랙박스 AI #VH-05 (시연)',
    detectedAt: '2026-12-02 17:20',
    advertiser: '가상헬스클럽 [샘플]',
    phone: '010-0000-1006',
    extractedText: '신규 오픈 PT 50% 할인 이벤트',
    violationRule: '옥외광고물법 제3조 및 시행령 제3조 — 보행 통행을 방해하는 입간판',
    fineAmount: 250000,
    confidence: 89.7,
    status: '미검토',
    rejectReason: ''
  }
];

// 권역별 지도 좌표(SVG 0~100 기준, 모의 위치)
const DISTRICT_COORDS = {
  '동탄 북광장': { x: 71, y: 40 },
  향남2지구: { x: 31, y: 58 },
  병점동: { x: 52, y: 30 },
  진안동: { x: 63, y: 25 },
  반월동: { x: 76, y: 21 },
  화산동: { x: 44, y: 46 },
};

const samplePresets = [
  {
    district: '동탄 북광장',
    address: '화성시 반송동 00-0 (동탄 북광장 사거리)',
    adType: '현수막',
    advertiser: '(주)행복분양대행 [시연샘플]',
    phone: '010-0000-5678',
    extractedText: '동탄역 신도시 상가·오피스텔 특별분양 / 가로 8.2m 규격초과',
    violationRule: '옥외광고물법 제3조 및 경기도 옥외광고물 조례 제12조 — 지정게시대 외 무단 게시(신고 검인 없음)',
    fineAmount: 300000,
    confidence: 98.2,
    themeClass: ''
  },
  {
    district: '향남2지구',
    address: '화성시 향남읍 행정리 000-0 (보행자 전용도로)',
    adType: '에어라이트',
    advertiser: '가상코인노래방 향남점 [시연샘플]',
    phone: '010-0000-3344',
    extractedText: '24시간 연중무휴 / 야간 LED 풍선형 입간판 도로 무단 점용',
    violationRule: '옥외광고물법 제3조 및 시행령 제3조 — 풍선형 입간판의 보행로 무단 점용',
    fineAmount: 400000,
    confidence: 96.5,
    themeClass: 'theme-indigo'
  },
  {
    district: '병점동',
    address: '화성시 병점동 000-0 (병점역 1번 출구 앞)',
    adType: '입간판',
    advertiser: '가상프리미엄독서실 [시연샘플]',
    phone: '010-0000-7788',
    extractedText: '기말고사 대비 집중관리반 모집 / 보행로 1.2m 침범',
    violationRule: '옥외광고물법 제3조 및 시행령 제3조 — 보행 통행을 방해하는 입간판',
    fineAmount: 250000,
    confidence: 93.9,
    themeClass: 'theme-emerald'
  }
];

const SEED_AUTOCALLS = [
  {
    id: 'AC-01',
    times: ['2026-11-27 22:10', '2026-11-28 23:40', '2026-11-29 00:30', '2026-11-20 21:50', '2026-11-21 22:30', '2026-11-14 23:15'],
    advertiser: '(주)가상부동산컨설팅 [샘플]',
    phone: '010-0000-1001',
    violationCount: 14,
    hotspot: '동탄 북광장·남광장',
    peakHours: '금·토 21:00~02:00 (단속 취약시간)',
    callInterval: '15분 간격 집중 경고 (고위험 상습)',
    status: '발신대기',
    callCount: 6
  },
  {
    id: 'AC-02',
    times: ['2026-11-29 08:10', '2026-11-30 09:20', '2026-11-22 07:40', '2026-11-23 10:05'],
    advertiser: '가상건설분양대행 [샘플]',
    phone: '010-0000-1002',
    violationCount: 9,
    hotspot: '향남2지구·봉담읍',
    peakHours: '토·일 07:00~11:00',
    callInterval: '30분 간격 자동 경고 (중위험 반복)',
    status: '경고발신완료',
    callCount: 4
  },
  {
    id: 'AC-03',
    times: ['2026-11-25 18:30', '2026-11-26 19:10', '2026-12-01 20:05'],
    advertiser: 'OO가구할인매장 [샘플]',
    phone: '010-0000-1003',
    violationCount: 3,
    hotspot: '병점동·진안동',
    peakHours: '평일 18:00~21:00',
    callInterval: '1시간 간격 계도 안내 (초기 위반)',
    status: '발신대기',
    callCount: 1
  }
];

const SEED_AUDIT = [
  {
    timestamp: '2026-12-02 21:41:05',
    actor: 'AI OCR/LLM 엔진 (모의)',
    caseId: 'HS-2026-1041',
    action: '초안 자동 생성',
    detail: '광고주 문구·연락처 추출 및 과태료 600,000원 산정 완료'
  },
  {
    timestamp: '2026-12-02 18:52:19',
    actor: '도시경관과 행정주무관 (시연계정)',
    caseId: 'HS-2026-1045',
    action: '최종 결재 및 처분 승인',
    detail: '인간 최종 검토(Human-in-the-loop) 후 과태료 사전통지서 승인'
  }
];

const SEED_CHAT = [
  {
    role: 'bot',
    text: '안녕하세요! 화성특례시 옥외광고물 인허가 안내 AI입니다. 옥외광고물법·시행령·경기도/화성시 조례 조문에서 찾은 내용으로만 답하고, 답마다 근거 조문을 함께 보여 드립니다.',
    cites: []
  }
];
