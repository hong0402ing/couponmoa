"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "./lib/supabase";
import {
  Search,
  Ticket,
  Store,
  Globe,
  Copy,
  Check,
  ExternalLink,
  QrCode,
  Wallet,
  Plus,
  X,
  Clock,
  Lock,
  CheckCircle2,
  Building2,
  RefreshCw,
  Database,
} from "lucide-react";

type CouponType = "ONLINE" | "OFFLINE";

interface Coupon {
  id: string;
  brand: string;
  title: string;
  discount_badge: string;
  category: string;
  type: CouponType;
  code?: string | null;
  affiliate_url?: string | null;
  location?: string | null;
  commission_rate: string;
  estimated_fee: number;
  expiry: string;
  description?: string | null;
  created_at?: string;
}

interface CommissionLog {
  id: string;
  coupon_id?: string | null;
  brand: string;
  title: string;
  type: CouponType;
  fee: number;
  created_at: string;
}

const CATEGORIES = ["전체", "배달/외식", "카페/디저트", "쇼핑/패션", "뷰티/헬스", "여행/레저"];
const ADMIN_PASSCODE = "admin2026"; // 운영자 대시보드 초기 비밀번호

export default function CouponMoaRealApp() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [logs, setLogs] = useState<CommissionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [typeFilter, setTypeFilter] = useState<"ALL" | CouponType>("ALL");
  const [categoryFilter, setCategoryFilter] = useState("전체");
  const [searchQuery, setSearchQuery] = useState("");

  // 사용자 로컬 쿠폰함 (브라우저 저장소 연동)
  const [myCouponIds, setMyCouponIds] = useState<string[]>([]);
  const [usedCouponIds, setUsedCouponIds] = useState<string[]>([]);

  // 모달 & 관리자 인증 상태
  const [activeCoupon, setActiveCoupon] = useState<Coupon | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showAdminModal, setShowAdminModal] = useState(false);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState(false);
  const [adminInputPw, setAdminInputPw] = useState("");
  const [showMyWallet, setShowMyWallet] = useState(false);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(899);

  // 신규 쿠폰 등록 폼 상태
  const [newBrand, setNewBrand] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newBadge, setNewBadge] = useState("");
  const [newCategory, setNewCategory] = useState("배달/외식");
  const [newType, setNewType] = useState<CouponType>("ONLINE");
  const [newCode, setNewCode] = useState("");
  const [newAffiliateUrl, setNewAffiliateUrl] = useState("");
  const [newLocation, setNewLocation] = useState("");
  const [newCommissionRate, setNewCommissionRate] = useState("건당 2,000원");
  const [newFee, setNewFee] = useState("2000");
  const [newDesc, setNewDesc] = useState("");

  // Supabase 실제 데이터 불러오기
  const fetchDatabaseData = useCallback(async () => {
    setLoading(true);
    const [couponsRes, logsRes] = await Promise.all([
      supabase.from("coupons").select("*").order("created_at", { ascending: false }),
      supabase.from("commission_logs").select("*").order("created_at", { ascending: false }).limit(50),
    ]);

    if (!couponsRes.error && couponsRes.data) {
      setCoupons(couponsRes.data as Coupon[]);
    }
    if (!logsRes.error && logsRes.data) {
      setLogs(logsRes.data as CommissionLog[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchDatabaseData();
    const savedWallet = localStorage.getItem("cm_wallet");
    const savedUsed = localStorage.getItem("cm_used");
    if (savedWallet) setMyCouponIds(JSON.parse(savedWallet));
    if (savedUsed) setUsedCouponIds(JSON.parse(savedUsed));
  }, [fetchDatabaseData]);

  useEffect(() => {
    if (!activeCoupon || activeCoupon.type !== "OFFLINE") return;
    setQrSecondsLeft(899);
    const timer = setInterval(() => {
      setQrSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [activeCoupon]);

  const filteredCoupons = useMemo(() => {
    return coupons.filter((c) => {
      const matchType = typeFilter === "ALL" || c.type === typeFilter;
      const matchCat = categoryFilter === "전체" || c.category === categoryFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchQuery =
        !q ||
        c.brand.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        (c.location && c.location.toLowerCase().includes(q));
      return matchType && matchCat && matchQuery;
    });
  }, [coupons, typeFilter, categoryFilter, searchQuery]);

  const totalRevenue = useMemo(() => logs.reduce((acc, cur) => acc + cur.fee, 0), [logs]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const formatTimeKST = (isoStr: string) => {
    const d = new Date(isoStr);
    return d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });
  };

  const handleCopyCode = (coupon: Coupon) => {
    if (!coupon.code) return;
    navigator.clipboard.writeText(coupon.code);
    setCopiedId(coupon.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleOpenCoupon = (coupon: Coupon) => {
    if (!myCouponIds.includes(coupon.id)) {
      const updated = [...myCouponIds, coupon.id];
      setMyCouponIds(updated);
      localStorage.setItem("cm_wallet", JSON.stringify(updated));
    }
    setActiveCoupon(coupon);
  };

  // 실제 DB에 전환 로그 기록 + 제휴사 링크 이동
  const handleRealAction = async (coupon: Coupon) => {
    setSubmitting(true);
    const { data, error } = await supabase
      .from("commission_logs")
      .insert([
        {
          coupon_id: coupon.id,
          brand: coupon.brand,
          title: coupon.title,
          type: coupon.type,
          fee: coupon.estimated_fee,
        },
      ])
      .select()
      .single();

    if (!error && data) {
      setLogs((prev) => [data as CommissionLog, ...prev]);
    }

    if (coupon.type === "ONLINE") {
      const targetUrl = coupon.affiliate_url?.startsWith("http")
        ? coupon.affiliate_url
        : `https://${coupon.affiliate_url || "www.coupang.com"}`;
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    } else {
      const updatedUsed = [...usedCouponIds, coupon.id];
      setUsedCouponIds(updatedUsed);
      localStorage.setItem("cm_used", JSON.stringify(updatedUsed));
    }

    setSubmitting(false);
    setActiveCoupon(null);
  };

  // 실제 DB에 신규 쿠폰 영구 저장
  const handleAddCouponToDB = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrand.trim() || !newTitle.trim() || !newBadge.trim()) return;

    setSubmitting(true);
    const feeNum = Number(newFee) || 0;

    const payload = {
      brand: newBrand.trim(),
      title: newTitle.trim(),
      discount_badge: newBadge.trim(),
      category: newCategory,
      type: newType,
      code: newType === "ONLINE" ? newCode.trim() || null : null,
      affiliate_url: newType === "ONLINE" ? newAffiliateUrl.trim() || null : null,
      location: newType === "OFFLINE" ? newLocation.trim() || "전국 가맹점" : null,
      commission_rate: newCommissionRate.trim() || `건당 ${feeNum.toLocaleString()}원`,
      estimated_fee: feeNum,
      expiry: "2026.12.31",
      description:
        newDesc.trim() ||
        (newType === "ONLINE"
          ? "제휴 전용 링크 접속 후 쿠폰 코드 적용 시 즉시 할인"
          : "매장 방문 후 카운터 직원에게 QR코드를 제시해 주세요."),
    };

    const { data, error } = await supabase.from("coupons").insert([payload]).select().single();

    if (error) {
      alert("DB 저장 중 오류가 발생했습니다: " + error.message);
    } else if (data) {
      setCoupons((prev) => [data as Coupon, ...prev]);
      setNewBrand("");
      setNewTitle("");
      setNewBadge("");
      setNewCode("");
      setNewAffiliateUrl("");
      setNewLocation("");
      setNewDesc("");
      alert("실제 데이터베이스에 쿠폰이 영구 등록되었습니다!");
    }
    setSubmitting(false);
  };

  // 초기 기본 쿠폰 6종 실제 DB에 일괄 삽입
  const handleSeedInitialCoupons = async () => {
    setSubmitting(true);
    const starters = [
      {
        brand: "쿠팡 파트너스",
        title: "로켓배송 인기 생필품·가전 특가 기획전",
        discount_badge: "최대 25% OFF",
        category: "쇼핑/패션",
        type: "ONLINE",
        code: "자동적용 링크",
        affiliate_url: "https://www.coupang.com",
        commission_rate: "결제액의 3%",
        estimated_fee: 2400,
        expiry: "상시 진행",
        description: "제휴 링크 경유 후 24시간 이내 구매 시 자동 정산 연동",
      },
      {
        brand: "무신사",
        title: "시즌 아우터·스니커즈 장바구니 할인 코드",
        discount_badge: "15% 쿠폰팩",
        category: "쇼핑/패션",
        type: "ONLINE",
        code: "MUSINSA15",
        affiliate_url: "https://www.musinsa.com",
        commission_rate: "결제액의 4.5%",
        estimated_fee: 3800,
        expiry: "2026.12.31",
        description: "5만원 이상 구매 시 최대 2만원 즉시 할인",
      },
      {
        brand: "여기어때",
        title: "국내 호캉스·펜션 주말 숙박 전용 쿠폰",
        discount_badge: "10,000원 할인",
        category: "여행/레저",
        type: "ONLINE",
        code: "YEOGI10K",
        affiliate_url: "https://www.yeogi.com",
        commission_rate: "예약건당 5%",
        estimated_fee: 5500,
        expiry: "2026.12.31",
        description: "전 숙소 카테고리 10만원 이상 예약 시 적용",
      },
      {
        brand: "성수 로스터리 카페",
        title: "아메리카노 및 시그니처 라떼 1+1 매장권",
        discount_badge: "1잔 무료",
        category: "카페/디저트",
        type: "OFFLINE",
        location: "서울 성수동 연무장길",
        commission_rate: "방문건당 1,200원",
        estimated_fee: 1200,
        expiry: "2026.12.31",
        description: "매장 카운터 QR 제시 시 즉시 적용",
      },
      {
        brand: "강남역 브루클린 버거",
        title: "수제버거 세트 주문 시 치즈프라이 무료 증정",
        discount_badge: "사이드 무료",
        category: "배달/외식",
        type: "OFFLINE",
        location: "서울 강남역 11번출구",
        commission_rate: "방문건당 2,000원",
        estimated_fee: 2000,
        expiry: "2026.12.31",
        description: "테이블당 1매 사용 가능",
      },
      {
        brand: "과천 바디핏 피트니스",
        title: "헬스 + GX 일일 입장권 50% 현장 할인",
        discount_badge: "50% 할인",
        category: "뷰티/헬스",
        type: "OFFLINE",
        location: "경기 과천시 중앙동",
        commission_rate: "방문건당 2,500원",
        estimated_fee: 2500,
        expiry: "2026.12.31",
        description: "운동복·수건 무료 대여 포함",
      },
    ];

    const { error } = await supabase.from("coupons").insert(starters);
    if (!error) {
      await fetchDatabaseData();
    } else {
      alert("오류: " + error.message);
    }
    setSubmitting(false);
  };

  const handleAdminUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (adminInputPw === ADMIN_PASSCODE) {
      setIsAdminUnlocked(true);
      setAdminInputPw("");
    } else {
      alert("비밀번호가 올바르지 않습니다.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* 상단 네비게이션 */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Ticket className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-extrabold tracking-tight text-slate-900">
                  쿠폰모아 <span className="text-indigo-600">COUPONMOA</span>
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                  <Database className="h-3 w-3" /> LIVE DB 연동됨
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">
                대한민국 모든 온라인 제휴 · 오프라인 매장 통합 쿠폰 허브
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowMyWallet(true)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Wallet className="h-4 w-4 text-indigo-600" />
              <span>내 쿠폰함</span>
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-700">
                {myCouponIds.length}
              </span>
            </button>

            <button
              onClick={() => setShowAdminModal(true)}
              className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Lock className="h-4 w-4 text-amber-400" />
              <span>운영자 관리</span>
            </button>
          </div>
        </div>
      </header>

      {/* 히어로 & 검색 영역 */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-indigo-50/70 to-white px-4 py-8">
        <div className="mx-auto max-w-4xl text-center">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold text-indigo-700">
            <Building2 className="h-3.5 w-3.5" />
            공식 제휴(CPS) + 가맹점 직접 입점(O2O) 실시간 플랫폼
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            결제 전 3초, 오늘 쓸 수 있는 모든 쿠폰을 한곳에서
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            온라인 쇼핑몰 할인코드부터 내 주변 카페·맛집 QR 쿠폰까지 무료로 발급받으세요.
          </p>

          <div className="relative mx-auto mt-6 max-w-xl">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="브랜드, 메뉴, 지역명 검색 (예: 무신사, 성수, 버거, 과천)"
              className="w-full rounded-2xl border border-slate-300 bg-white py-3.5 pl-12 pr-4 text-sm shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
            />
          </div>

          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {[
              { key: "ALL", label: "전체 쿠폰", icon: Ticket },
              { key: "ONLINE", label: "온라인 제휴 코드 (CPS)", icon: Globe },
              { key: "OFFLINE", label: "오프라인 매장 QR (O2O)", icon: Store },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = typeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setTypeFilter(tab.key as "ALL" | CouponType)}
                  className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 메인 콘텐츠 */}
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between gap-4 overflow-x-auto pb-2">
          <div className="flex gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`whitespace-nowrap rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${
                  categoryFilter === cat
                    ? "bg-slate-900 text-white"
                    : "bg-white text-slate-600 hover:bg-slate-100"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchDatabaseData}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
              title="새로고침"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <span className="whitespace-nowrap text-xs font-medium text-slate-500">
              총 <strong className="text-slate-900">{filteredCoupons.length}</strong>개
            </span>
          </div>
        </div>

        {/* 로딩 또는 빈 DB 안내 */}
        {loading ? (
          <div className="py-20 text-center text-sm text-slate-500">
            실제 데이터베이스에서 쿠폰 목록을 불러오는 중입니다...
          </div>
        ) : coupons.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12 text-center">
            <Database className="mx-auto h-10 w-10 text-indigo-500" />
            <h3 className="mt-3 text-base font-bold text-slate-900">
              아직 데이터베이스에 등록된 쿠폰이 없습니다
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              우측 상단 [운영자 관리]에서 직접 쿠폰을 등록하거나, 아래 버튼으로 기본 쿠폰 6종을 DB에 채워보세요.
            </p>
            <button
              disabled={submitting}
              onClick={handleSeedInitialCoupons}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              {submitting ? "DB에 저장 중..." : "기본 쿠폰 6종 실제 DB에 생성하기"}
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredCoupons.map((coupon) => {
              const isOnline = coupon.type === "ONLINE";
              const isUsed = usedCouponIds.includes(coupon.id);

              return (
                <div
                  key={coupon.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
                          isOnline ? "bg-blue-50 text-blue-700" : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {isOnline ? <Globe className="h-3 w-3" /> : <Store className="h-3 w-3" />}
                        {isOnline ? "온라인 제휴" : "매장 방문 QR"}
                      </span>
                      <span className="text-xs text-slate-400">{coupon.category}</span>
                    </div>

                    <div className="mt-3 flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900">{coupon.brand}</h3>
                      <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-sm font-extrabold text-indigo-600">
                        {coupon.discount_badge}
                      </span>
                    </div>

                    <p className="mt-1.5 text-sm font-medium text-slate-700">{coupon.title}</p>
                    <p className="mt-1 text-xs text-slate-500">{coupon.description}</p>
                  </div>

                  <div className="mt-5 border-t border-dashed border-slate-200 pt-3.5">
                    <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
                      <span>{isOnline ? `유효기간: ${coupon.expiry}` : `📍 ${coupon.location}`}</span>
                      <span className="font-medium text-slate-400">공식 제휴 혜택</span>
                    </div>

                    <button
                      disabled={isUsed}
                      onClick={() => handleOpenCoupon(coupon)}
                      className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold transition ${
                        isUsed
                          ? "cursor-not-allowed bg-slate-100 text-slate-400"
                          : isOnline
                          ? "bg-indigo-600 text-white hover:bg-indigo-700"
                          : "bg-emerald-600 text-white hover:bg-emerald-700"
                      }`}
                    >
                      {isUsed ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          매장 사용 완료
                        </>
                      ) : isOnline ? (
                        <>
                          <ExternalLink className="h-4 w-4" />
                          할인 코드 받기 · 제휴 이동
                        </>
                      ) : (
                        <>
                          <QrCode className="h-4 w-4" />
                          매장 QR 쿠폰 발급받기
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* 법적 고지 푸터 */}
      <footer className="mt-12 border-t border-slate-200 bg-white px-4 py-8 text-xs text-slate-500">
        <div className="mx-auto max-w-6xl space-y-2">
          <p className="font-semibold text-slate-700">쿠폰모아 (COUPONMOA) 파트너십 및 법적 고지</p>
          <p>
            • 본 플랫폼에 게시된 온라인 제휴 링크를 통해 상품 구매 또는 예약이 이루어질 경우, 제휴사로부터 일정액의 중계 수수료를 제공받을 수 있습니다.
          </p>
          <p>
            • 오프라인 매장 쿠폰은 쿠폰모아와 공식 입점 계약을 체결한 가맹점에서 직접 제공한 혜택이며, 무단 크롤링 데이터를 사용하지 않습니다.
          </p>
        </div>
      </footer>

      {/* 쿠폰 상세/실제 이동 모달 */}
      {activeCoupon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold text-indigo-600">{activeCoupon.brand}</span>
                <h3 className="text-lg font-extrabold text-slate-900">{activeCoupon.title}</h3>
              </div>
              <button
                onClick={() => setActiveCoupon(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {activeCoupon.type === "ONLINE" ? (
              <div className="mt-5 space-y-4">
                {activeCoupon.code && (
                  <div className="rounded-xl bg-slate-50 p-4 text-center">
                    <p className="text-xs text-slate-500">할인 프로모션 코드</p>
                    <div className="mt-2 flex items-center justify-center gap-2">
                      <code className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-base font-extrabold tracking-wider text-indigo-600">
                        {activeCoupon.code}
                      </code>
                      <button
                        onClick={() => handleCopyCode(activeCoupon)}
                        className="flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800"
                      >
                        {copiedId === activeCoupon.id ? (
                          <>
                            <Check className="h-4 w-4 text-emerald-400" /> 복사됨
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" /> 복사
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                <button
                  disabled={submitting}
                  onClick={() => handleRealAction(activeCoupon)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3.5 text-sm font-bold text-white hover:bg-indigo-700"
                >
                  <ExternalLink className="h-4 w-4" />
                  {submitting ? "연결 중..." : "제휴 사이트로 바로 이동하기"}
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-4 text-center">
                <div className="mx-auto flex w-48 flex-col items-center rounded-2xl border-2 border-emerald-500 bg-white p-4">
                  <QrCode className="h-32 w-32 text-slate-900" />
                  <span className="mt-2 font-mono text-xs font-bold text-slate-500">
                    CM-{activeCoupon.id.slice(0, 6).toUpperCase()}
                  </span>
                </div>

                <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-bold text-rose-600">
                  <Clock className="h-3.5 w-3.5" />
                  유효시간 {formatTimer(qrSecondsLeft)} 남음
                </div>

                <p className="text-xs text-slate-500">
                  매장 카운터 직원에게 위 QR코드를 보여주세요. 직원 확인 시 즉시 할인 적용 및 정산이 기록됩니다.
                </p>

                <button
                  disabled={submitting}
                  onClick={() => handleRealAction(activeCoupon)}
                  className="w-full rounded-xl bg-emerald-600 py-3.5 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  {submitting ? "처리 중..." : "매장 직원 확인 완료 (사용 처리)"}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 내 쿠폰함 모달 */}
      {showMyWallet && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-extrabold">내 쿠폰함 ({myCouponIds.length})</h3>
              <button onClick={() => setShowMyWallet(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="mt-4 max-h-80 space-y-2.5 overflow-y-auto">
              {myCouponIds.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">
                  아직 발급받은 쿠폰이 없습니다.
                </p>
              ) : (
                coupons
                  .filter((c) => myCouponIds.includes(c.id))
                  .map((c) => (
                    <div
                      key={c.id}
                      onClick={() => {
                        setShowMyWallet(false);
                        setActiveCoupon(c);
                      }}
                      className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 p-3 hover:bg-slate-50"
                    >
                      <div>
                        <p className="text-xs font-bold text-indigo-600">{c.brand}</p>
                        <p className="text-sm font-semibold">{c.title}</p>
                      </div>
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold">
                        {usedCouponIds.includes(c.id) ? "사용완료" : "사용하기"}
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 운영자 관리 대시보드 (비밀번호 보호됨) */}
      {showAdminModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  운영자 전용 수익 정산 & 쿠폰 등록
                </h3>
                <p className="text-xs text-slate-500">Supabase 실시간 데이터베이스 연동 중</p>
              </div>
              <button onClick={() => setShowAdminModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            {!isAdminUnlocked ? (
              <form onSubmit={handleAdminUnlock} className="my-8 mx-auto max-w-xs space-y-3 text-center">
                <Lock className="mx-auto h-10 w-10 text-slate-700" />
                <p className="text-sm font-bold text-slate-800">운영자 비밀번호를 입력하세요</p>
                <p className="text-xs text-slate-400">(초기 설정 비밀번호: admin2026)</p>
                <input
                  type="password"
                  value={adminInputPw}
                  onChange={(e) => setAdminInputPw(e.target.value)}
                  placeholder="비밀번호 입력"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-center text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
                >
                  잠금 해제
                </button>
              </form>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-xl bg-slate-900 p-4 text-white">
                    <p className="text-xs text-slate-400">DB 누적 예상 수수료</p>
                    <p className="mt-1 text-xl font-extrabold text-emerald-400">
                      {totalRevenue.toLocaleString()}원
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">온라인 클릭/전환</p>
                    <p className="mt-1 text-xl font-extrabold text-indigo-600">
                      {logs.filter((l) => l.type === "ONLINE").length}건
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-4">
                    <p className="text-xs text-slate-500">오프라인 매장 사용</p>
                    <p className="mt-1 text-xl font-extrabold text-emerald-600">
                      {logs.filter((l) => l.type === "OFFLINE").length}건
                    </p>
                  </div>
                </div>

                {/* 실제 DB 전환 로그 테이블 */}
                <div className="mt-6">
                  <h4 className="mb-2 text-sm font-bold text-slate-800">실시간 전환 및 정산 로그 (DB)</h4>
                  <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-3 py-2">발생 시각</th>
                          <th className="px-3 py-2">브랜드/가맹점</th>
                          <th className="px-3 py-2">유형</th>
                          <th className="px-3 py-2 text-right">예상 수수료</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {logs.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-3 py-6 text-center text-slate-400">
                              아직 기록된 전환 내역이 없습니다.
                            </td>
                          </tr>
                        ) : (
                          logs.map((log) => (
                            <tr key={log.id}>
                              <td className="px-3 py-2 text-slate-500">{formatTimeKST(log.created_at)}</td>
                              <td className="px-3 py-2 font-semibold">{log.brand}</td>
                              <td className="px-3 py-2">
                                <span
                                  className={`rounded px-1.5 py-0.5 font-bold ${
                                    log.type === "ONLINE"
                                      ? "bg-blue-50 text-blue-700"
                                      : "bg-emerald-50 text-emerald-700"
                                  }`}
                                >
                                  {log.type === "ONLINE" ? "온라인 CPS" : "오프라인 O2O"}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right font-bold text-emerald-600">
                                +{log.fee.toLocaleString()}원
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 실제 DB 신규 쿠폰 등록 폼 */}
                <form onSubmit={handleAddCouponToDB} className="mt-6 rounded-xl bg-slate-50 p-4">
                  <h4 className="mb-3 flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Plus className="h-4 w-4 text-indigo-600" />
                    실제 제휴 / 가맹점 쿠폰 DB 등록
                  </h4>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      required
                      placeholder="브랜드 또는 매장명 (예: 쿠팡, 올리브영)"
                      value={newBrand}
                      onChange={(e) => setNewBrand(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      required
                      placeholder="혜택 배지 (예: 5,000원 할인)"
                      value={newBadge}
                      onChange={(e) => setNewBadge(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      required
                      placeholder="쿠폰 제목 (예: 전 상품 즉시 할인 기획전)"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-2"
                    />
                    <select
                      value={newType}
                      onChange={(e) => setNewType(e.target.value as CouponType)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      <option value="ONLINE">온라인 제휴 (CPS)</option>
                      <option value="OFFLINE">오프라인 매장 (O2O)</option>
                    </select>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    >
                      {CATEGORIES.filter((c) => c !== "전체").map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>

                    {newType === "ONLINE" ? (
                      <>
                        <input
                          required
                          placeholder="내 실제 제휴 트래킹 URL (예: https://link.coupang.com/...)"
                          value={newAffiliateUrl}
                          onChange={(e) => setNewAffiliateUrl(e.target.value)}
                          className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs sm:col-span-2"
                        />
                        <input
                          placeholder="할인 코드 (선택사항, 예: WELCOME2026)"
                          value={newCode}
                          onChange={(e) => setNewCode(e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                        />
                      </>
                    ) : (
                      <input
                        required
                        placeholder="가맹점 위치 (예: 서울 강남구 역삼동)"
                        value={newLocation}
                        onChange={(e) => setNewLocation(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    )}

                    <input
                      type="number"
                      placeholder="건당 예상 수수료 (숫자만, 예: 2000)"
                      value={newFee}
                      onChange={(e) => setNewFee(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                    />
                    <input
                      placeholder="이용 안내 문구 (선택사항)"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs sm:col-span-2"
                    />
                  </div>
                  <button
                    disabled={submitting}
                    type="submit"
                    className="mt-3 w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    {submitting ? "DB 저장 중..." : "실제 데이터베이스에 쿠폰 등록하기"}
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}