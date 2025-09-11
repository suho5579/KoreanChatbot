import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Calendar, AlertTriangle, Clock, FileX, ChevronLeft, ChevronRight, Search, Filter, Download, RefreshCw, BarChart3, Package } from "lucide-react";
import { useState, useMemo, useEffect } from "react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { WorkLogForm } from "./work-log-form";
import { BulkUpload } from "./bulk-upload";
import { isOverdue, isToday } from "@shared/schema";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function WorkLogDashboard() {
  // ✅ 모든 useState Hook을 최상단에 일관된 순서로 배치
  const [showForm, setShowForm] = useState(false);
  const [selectedWorkLog, setSelectedWorkLog] = useState<any>(null);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewMode, setViewMode] = useState("table");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  
  // ✅ useQueryClient Hook
  const queryClient = useQueryClient();

  // ✅ 모든 useQuery Hook을 조건부 옵션 없이 일관되게 배치
  const { data: stats = {
    todayDelivery: 0,
    overdueOrders: 0,
    pendingPayment: 0,
    missingFiles: 0
  }, isLoading: statsLoading } = useQuery({
    queryKey: ["/api/work-logs/stats/summary"],
  });

  const { data: monthlyWorkLogs = [], isLoading: logsLoading, refetch } = useQuery({
    queryKey: ["/api/work-logs", selectedYear, selectedMonth],
  });
  
  // ✅ 모든 useMemo Hook
  const filteredWorkLogs = useMemo(() => {
    let filtered = monthlyWorkLogs;
    
    if (searchTerm) {
      filtered = filtered.filter((log: any) => 
        log.customerName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.contactName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.memo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        log.orderChannel?.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }
    
    if (statusFilter !== "all") {
      filtered = filtered.filter((log: any) => {
        const deliveryRequest = log.deliveryRequest ? new Date(log.deliveryRequest) : null;
        switch (statusFilter) {
          case "overdue":
            return deliveryRequest && isOverdue(deliveryRequest);
          case "today":
            return deliveryRequest && isToday(deliveryRequest);
          case "pending-payment":
            return !log.paymentStatus || log.paymentStatus === "미입금";
          case "completed":
            return log.paymentStatus === "입금완료" && log.deliveryDate;
          default:
            return true;
        }
      });
    }
    
    return filtered;
  }, [monthlyWorkLogs, searchTerm, statusFilter]);

  // ✅ 모든 useEffect Hook
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    if (autoRefresh) {
      interval = setInterval(() => {
        queryClient.invalidateQueries({ queryKey: ["/api/work-logs/stats/summary"] });
        queryClient.invalidateQueries({ queryKey: ["/api/work-logs", selectedYear, selectedMonth] });
      }, 30000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [autoRefresh, queryClient, selectedYear, selectedMonth]);

  // ✅ 변수들과 함수들을 Hook 이후에 배치
  const isLoading = statsLoading || logsLoading;
  const todayDeliveryCount = stats?.todayDelivery || 0;
  const overdueCount = stats?.overdueOrders || 0;
  const pendingPaymentCount = stats?.pendingPayment || 0;
  const missingFilesCount = stats?.missingFiles || 0;
  const monthlyOrders = filteredWorkLogs || [];
  
  const goToPreviousMonth = () => {
    if (selectedMonth === 1) {
      setSelectedYear(selectedYear - 1);
      setSelectedMonth(12);
    } else {
      setSelectedMonth(selectedMonth - 1);
    }
  };
  
  const goToNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedYear(selectedYear + 1);
      setSelectedMonth(1);
    } else {
      setSelectedMonth(selectedMonth + 1);
    }
  };
  
  const goToCurrentMonth = () => {
    const now = new Date();
    setSelectedYear(now.getFullYear());
    setSelectedMonth(now.getMonth() + 1);
  };

  const dashboardCards = [
    {
      title: "오늘 출고",
      value: todayDeliveryCount,
      icon: Calendar,
      description: "오늘 출고 예정인 주문",
      color: "bg-blue-500",
      textColor: "text-blue-600",
      bgColor: "bg-blue-50"
    },
    {
      title: "지연 주문",
      value: overdueCount,
      icon: AlertTriangle,
      description: "마감일이 지난 주문",
      color: "bg-red-500", 
      textColor: "text-red-600",
      bgColor: "bg-red-50"
    },
    {
      title: "결제 대기",
      value: pendingPaymentCount,
      icon: Clock,
      description: "입금 확인이 필요한 주문",
      color: "bg-yellow-500",
      textColor: "text-yellow-600", 
      bgColor: "bg-yellow-50"
    },
    {
      title: "파일 미수신",
      value: missingFilesCount,
      icon: FileX,
      description: "파일이 업로드되지 않은 주문",
      color: "bg-gray-500",
      textColor: "text-gray-600",
      bgColor: "bg-gray-50"
    }
  ];

  const getStatusBadge = (workLog: any) => {
    const deliveryRequest = workLog.deliveryRequest ? new Date(workLog.deliveryRequest) : null;
    
    if (deliveryRequest && isOverdue(deliveryRequest)) {
      return <Badge variant="destructive">지연</Badge>;
    }
    
    if (deliveryRequest && isToday(deliveryRequest)) {
      return <Badge className="bg-blue-100 text-blue-800">오늘 출고</Badge>;
    }

    if (!workLog.paymentStatus || workLog.paymentStatus === "미입금") {
      return <Badge variant="secondary">결제 대기</Badge>;
    }

    if (!workLog.fileUploaded) {
      return <Badge variant="outline">파일 대기</Badge>;
    }

    return <Badge variant="secondary">진행중</Badge>;
  };

  // ✅ JSX에서만 조건부 렌더링 - Hook 순서 일관성 보장
  return (
    <div className="container mx-auto px-4 py-8">
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mx-auto mb-4"></div>
            <p className="text-gray-600">대시보드를 불러오는 중...</p>
          </div>
        </div>
      ) : (
        <>
          {/* 🎨 창의적인 헤더 & 컨트롤 */}
          <div className="space-y-6 mb-8">
            {/* 메인 헤더 */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="p-3 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl text-white">
                  <BarChart3 className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-gray-900">💼 스마트 작업일지</h1>
                  <p className="text-gray-600 mt-1">📊 노션보다 더 강력한 주문 관리 시스템</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => setAutoRefresh(!autoRefresh)}
                  className={autoRefresh ? "bg-green-50 border-green-200 text-green-700" : ""}
                >
                  <RefreshCw className={`mr-2 h-4 w-4 ${autoRefresh ? 'animate-spin' : ''}`} />
                  {autoRefresh ? '자동새로고침' : '수동모드'}
                </Button>
                <Button 
                  variant="outline" 
                  size="sm"
                  onClick={() => refetch()}
                >
                  <Download className="mr-2 h-4 w-4" />
                  엑셀 내보내기
                </Button>
                <Button 
                  onClick={() => {
                    setSelectedWorkLog(null);
                    setShowForm(true);
                  }}
                  className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700"
                  data-testid="new-work-log-button"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  새 작업일지
                </Button>
              </div>
            </div>
            
            {/* 🔍 스마트 검색 & 필터 바 */}
            <Card className="p-4 bg-gradient-to-r from-gray-50 to-blue-50 border-0 shadow-sm">
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-[300px]">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                    <Input
                      placeholder="🔍 주문자, 대화명, 메모에서 검색..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-10 bg-white border-gray-200 focus:border-blue-400 focus:ring-blue-400"
                      data-testid="search-input"
                    />
                  </div>
                </div>
                
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[160px] bg-white">
                    <SelectValue placeholder="상태 필터" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">🌟 전체</SelectItem>
                    <SelectItem value="overdue">⚠️ 지연</SelectItem>
                    <SelectItem value="today">📅 오늘 출고</SelectItem>
                    <SelectItem value="pending-payment">💰 결제 대기</SelectItem>
                    <SelectItem value="completed">✅ 완료</SelectItem>
                  </SelectContent>
                </Select>
                
                <div className="flex items-center gap-2">
                  <Button
                    variant={viewMode === "table" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setViewMode("table")}
                    data-testid="table-view-btn"
                  >
                    📋 테이블
                  </Button>
                  <Button
                    variant={viewMode === "cards" ? "default" : "outline"}
                    size="sm"
                    onClick={() => setViewMode("cards")}
                    data-testid="cards-view-btn"
                  >
                    📇 카드
                  </Button>
                </div>
                
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                >
                  <Filter className="mr-2 h-4 w-4" />
                  고급 필터
                </Button>
              </div>
              
              {/* 검색 결과 정보 */}
              {searchTerm || statusFilter !== "all" ? (
                <div className="mt-3 pt-3 border-t border-gray-200">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">
                      🎯 <strong>{monthlyOrders.length}개</strong> 결과 찾음 
                      {searchTerm && `"${searchTerm}"에 대한 `}
                      {statusFilter !== "all" && `상태: ${statusFilter}`}
                    </span>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      onClick={() => {
                        setSearchTerm("");
                        setStatusFilter("all");
                      }}
                      className="text-blue-600 hover:text-blue-700"
                    >
                      필터 초기화
                    </Button>
                  </div>
                </div>
              ) : null}
            </Card>
          </div>

          {/* 🚀 대량 업로드 */}
          <div className="mb-8">
            <Card className="border-dashed border-2 border-gray-200 hover:border-blue-300 transition-colors">
              <CardContent className="p-6">
                <div className="flex items-center gap-3 mb-4">
                  <Package className="h-5 w-5 text-blue-600" />
                  <h3 className="font-semibold text-gray-900">📤 노션 데이터 대량 업로드</h3>
                </div>
                <BulkUpload />
              </CardContent>
            </Card>
          </div>

          {/* 통계 카드들 */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {dashboardCards.map((card) => {
              const IconComponent = card.icon;
              return (
                <Card key={card.title} className={`${card.bgColor} border-0`}>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className={`text-sm font-medium ${card.textColor} opacity-70`}>
                          {card.title}
                        </p>
                        <p className={`text-2xl font-bold ${card.textColor}`} data-testid={`stat-${card.title.replace(' ', '-')}`}>
                          {card.value}
                        </p>
                      </div>
                      <div className={`${card.color} p-3 rounded-full text-white`}>
                        <IconComponent className="h-6 w-6" />
                      </div>
                    </div>
                    <p className="text-xs text-gray-600 mt-2">{card.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* 월별 작업일지 테이블 */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  월별 작업일지
                </CardTitle>
                
                {/* 월 네비게이션 */}
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={goToPreviousMonth}
                    data-testid="prev-month-btn"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  
                  <div className="flex items-center gap-2 px-3 py-1 bg-gray-100 rounded-md">
                    <span className="font-medium text-sm">
                      {selectedYear}년 {selectedMonth}월
                    </span>
                  </div>
                  
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={goToNextMonth}
                    data-testid="next-month-btn"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                  
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={goToCurrentMonth}
                    className="text-blue-600 hover:text-blue-700"
                    data-testid="current-month-btn"
                  >
                    이번 달
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {monthlyOrders.length === 0 ? (
                <div className="text-center py-8">
                  <FileX className="mx-auto h-12 w-12 text-gray-400 mb-4" />
                  <p className="text-gray-600">{selectedYear}년 {selectedMonth}월에 등록된 작업일지가 없습니다</p>
                  <Button 
                    onClick={() => setShowForm(true)}
                    className="mt-4"
                    variant="outline"
                  >
                    이번 달 첫 작업일지 만들기
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table className="min-w-[2000px]">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[80px]">주문일</TableHead>
                        <TableHead className="min-w-[100px]">주문자</TableHead>
                        <TableHead className="min-w-[80px]">주문경로</TableHead>
                        <TableHead className="min-w-[80px]">상담채널</TableHead>
                        <TableHead className="min-w-[80px]">대화명</TableHead>
                        <TableHead className="min-w-[70px]">사이즈</TableHead>
                        <TableHead className="min-w-[60px]">수량</TableHead>
                        <TableHead className="min-w-[80px]">봉제실색</TableHead>
                        <TableHead className="min-w-[80px]">포장방법</TableHead>
                        <TableHead className="min-w-[90px]">출고요청일</TableHead>
                        <TableHead className="min-w-[80px]">출고일</TableHead>
                        <TableHead className="min-w-[80px]">제작업체</TableHead>
                        <TableHead className="min-w-[80px]">발주일</TableHead>
                        <TableHead className="min-w-[90px]">원단수령일</TableHead>
                        <TableHead className="min-w-[80px]">파일</TableHead>
                        <TableHead className="min-w-[100px]">비고</TableHead>
                        <TableHead className="min-w-[80px]">결제상태</TableHead>
                        <TableHead className="min-w-[80px]">결제금액</TableHead>
                        <TableHead className="min-w-[80px]">입금일</TableHead>
                        <TableHead className="min-w-[80px]">발행일</TableHead>
                        <TableHead className="min-w-[80px]">상태</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {monthlyOrders.map((workLog: any) => (
                        <TableRow 
                          key={workLog.id} 
                          data-testid={`work-log-row-${workLog.id}`}
                          className="cursor-pointer hover:bg-gray-50 transition-colors"
                          onClick={() => {
                            setSelectedWorkLog(workLog);
                            setShowForm(true);
                          }}
                        >
                          <TableCell className="text-xs">
                            {format(new Date(workLog.orderDate), "MM/dd", { locale: ko })}
                          </TableCell>
                          <TableCell className="font-medium text-sm">
                            {workLog.customerName && workLog.customerName !== "미지정" 
                              ? workLog.customerName 
                              : workLog.contactName || workLog.customerName || "미지정"}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="text-xs">
                              {workLog.orderChannel}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="text-xs">
                              {workLog.consultChannel || "-"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">{workLog.contactName || "-"}</TableCell>
                          <TableCell className="text-sm">{workLog.productSize}</TableCell>
                          <TableCell className="text-sm">{workLog.quantity}</TableCell>
                          <TableCell className="text-sm">{workLog.threadColor || "-"}</TableCell>
                          <TableCell className="text-sm">{workLog.packagingMethod || "-"}</TableCell>
                          <TableCell className="text-xs">
                            {workLog.deliveryRequest ? (
                              <span className={isOverdue(new Date(workLog.deliveryRequest)) ? "text-red-600" : ""}>
                                {format(new Date(workLog.deliveryRequest), "MM/dd", { locale: ko })}
                              </span>
                            ) : (
                              <span className="text-gray-400">미정</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {workLog.deliveryDate ? (
                              format(new Date(workLog.deliveryDate), "MM/dd", { locale: ko })
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm">{workLog.manufacturer || "-"}</TableCell>
                          <TableCell className="text-xs">
                            {workLog.orderPlacedDate ? (
                              format(new Date(workLog.orderPlacedDate), "MM/dd", { locale: ko })
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {workLog.fabricReceived ? (
                              format(new Date(workLog.fabricReceived), "MM/dd", { locale: ko })
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-sm">
                            {workLog.fileUploaded ? (
                              <Badge variant="default" className="text-xs bg-green-100 text-green-800">
                                업로드됨
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-xs text-gray-500">
                                대기
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-sm max-w-[100px] truncate" title={workLog.memo}>
                            {workLog.memo || "-"}
                          </TableCell>
                          <TableCell>
                            <Badge 
                              variant={workLog.paymentStatus === "입금완료" ? "default" : "secondary"}
                              className="text-xs"
                            >
                              {workLog.paymentStatus || "미정"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm">{workLog.paymentAmount || "-"}</TableCell>
                          <TableCell className="text-xs">
                            {workLog.paymentDate ? (
                              format(new Date(workLog.paymentDate), "MM/dd", { locale: ko })
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {workLog.invoiceDate ? (
                              format(new Date(workLog.invoiceDate), "MM/dd", { locale: ko })
                            ) : (
                              <span className="text-gray-400">-</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {getStatusBadge(workLog)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 작업일지 입력 폼 모달 */}
          {showForm && (
            <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
                <WorkLogForm
                  workLog={selectedWorkLog}
                  onClose={() => {
                    setShowForm(false);
                    setSelectedWorkLog(null);
                  }}
                  onSuccess={() => {
                    setShowForm(false);
                    setSelectedWorkLog(null);
                    queryClient.invalidateQueries({ queryKey: ["/api/work-logs", selectedYear, selectedMonth] });
                    queryClient.invalidateQueries({ queryKey: ["/api/work-logs/stats/summary"] });
                  }}
                />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}