import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Calendar, AlertTriangle, Clock, FileX, ChevronLeft, ChevronRight } from "lucide-react";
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
import { useState } from "react";
import { isOverdue, isToday } from "@shared/schema";

export function WorkLogDashboard() {
  const [showForm, setShowForm] = useState(false);
  const queryClient = useQueryClient();
  
  // 현재 선택된 년도와 월 (기본값: 현재 년월)
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);

  // 작업일지 통계 가져오기
  const { data: stats = {
    todayDelivery: 0,
    overdueOrders: 0,
    pendingPayment: 0,
    missingFiles: 0
  }, isLoading: statsLoading } = useQuery<{
    todayDelivery: number;
    overdueOrders: number;
    pendingPayment: number;
    missingFiles: number;
  }>({
    queryKey: ["/api/work-logs/stats/summary"],
  });

  // 월별 작업일지 가져오기
  const { data: monthlyWorkLogs = [], isLoading: logsLoading } = useQuery<any[]>({
    queryKey: ["/api/work-logs", selectedYear, selectedMonth],
  });

  if (statsLoading || logsLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900 mx-auto mb-4"></div>
            <p className="text-gray-600">대시보드를 불러오는 중...</p>
          </div>
        </div>
      </div>
    );
  }

  // 상태별 카운트 (통계에서 가져오기)
  const todayDeliveryCount = stats?.todayDelivery || 0;
  const overdueCount = stats?.overdueOrders || 0;
  const pendingPaymentCount = stats?.pendingPayment || 0;
  const missingFilesCount = stats?.missingFiles || 0;

  // 월별 작업일지 목록
  const monthlyOrders = monthlyWorkLogs || [];
  
  // 월 네비게이션 함수들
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

  return (
    <div className="container mx-auto px-4 py-8">
      {/* 헤더 */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900">작업일지 대시보드</h1>
          <p className="text-gray-600 mt-1">손수건 주문 제작 현황을 한눈에 확인하세요</p>
        </div>
        <div className="flex gap-2">
          <Button 
            onClick={() => setShowForm(true)}
            className="bg-blue-600 hover:bg-blue-700"
            data-testid="new-work-log-button"
          >
            <Plus className="mr-2 h-4 w-4" />
            새 작업일지
          </Button>
        </div>
      </div>

      {/* 대량 업로드 */}
      <div className="mb-8">
        <BulkUpload />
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
                    <TableRow key={workLog.id} data-testid={`work-log-row-${workLog.id}`}>
                      <TableCell className="text-xs">
                        {format(new Date(workLog.orderDate), "MM/dd", { locale: ko })}
                      </TableCell>
                      <TableCell className="font-medium text-sm">{workLog.customerName}</TableCell>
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
              onClose={() => setShowForm(false)}
              onSuccess={() => {
                setShowForm(false);
                // React Query 캐시 무효화로 데이터 새로고침
                queryClient.invalidateQueries({ queryKey: ["/api/work-logs", selectedYear, selectedMonth] });
                queryClient.invalidateQueries({ queryKey: ["/api/work-logs/stats/summary"] });
              }}
            />
          </div>
        </div>
      )}

    </div>
  );
}