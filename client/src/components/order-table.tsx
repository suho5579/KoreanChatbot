import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { 
  Search, 
  FileText, 
  Edit, 
  Trash2, 
  ChevronLeft, 
  ChevronRight 
} from "lucide-react";
import { 
  orderStatusLabels, 
  orderStatusColors, 
  type Order, 
  type Vendor 
} from "@shared/schema";

export default function OrderTable() {
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: orders, isLoading } = useQuery<Order[]>({
    queryKey: ["/api/orders", { search: searchQuery, status: statusFilter }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchQuery) params.append("search", searchQuery);
      if (statusFilter) params.append("status", statusFilter);
      
      const response = await fetch(`/api/orders?${params.toString()}`);
      if (!response.ok) throw new Error("Failed to fetch orders");
      return response.json();
    }
  });

  const { data: vendors } = useQuery<Vendor[]>({
    queryKey: ["/api/vendors"]
  });

  const deleteOrderMutation = useMutation({
    mutationFn: async (orderId: string) => {
      await apiRequest("DELETE", `/api/orders/${orderId}`);
    },
    onSuccess: () => {
      toast({
        title: "주문이 삭제되었습니다",
        description: "선택된 주문이 성공적으로 삭제되었습니다.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders/stats/summary"] });
    },
    onError: (error: any) => {
      toast({
        title: "삭제 실패",
        description: error.message || "주문 삭제 중 오류가 발생했습니다.",
        variant: "destructive",
      });
    }
  });

  const getVendorName = (vendorId: string) => {
    return vendors?.find(v => v.id === vendorId)?.name || "미지정";
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('ko-KR', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });
  };

  const handleDelete = (orderId: string) => {
    if (window.confirm("정말로 이 주문을 삭제하시겠습니까?")) {
      deleteOrderMutation.mutate(orderId);
    }
  };

  if (isLoading) {
    return (
      <Card className="shadow-sm">
        <CardContent className="p-6">
          <div className="text-center py-8">
            <div className="text-muted-foreground">주문 목록을 불러오는 중...</div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="shadow-sm" data-testid="card-order-table">
      <CardContent className="p-6">
        <div className="border-b border-border pb-6 mb-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <h2 className="text-lg font-semibold text-foreground">주문 목록</h2>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                <Input
                  placeholder="주문 검색..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 w-full sm:w-64"
                  data-testid="input-search-orders"
                />
              </div>
              <Select value={statusFilter || "all"} onValueChange={(value) => setStatusFilter(value === "all" ? "" : value)}>
                <SelectTrigger className="w-full sm:w-auto" data-testid="select-status-filter">
                  <SelectValue placeholder="전체 상태" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">전체 상태</SelectItem>
                  <SelectItem value="pending">대기중</SelectItem>
                  <SelectItem value="processing">진행중</SelectItem>
                  <SelectItem value="production">제작중</SelectItem>
                  <SelectItem value="completed">완료</SelectItem>
                  <SelectItem value="urgent">긴급</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted">
                <TableHead className="font-medium text-muted-foreground">주문번호</TableHead>
                <TableHead className="font-medium text-muted-foreground">파일명</TableHead>
                <TableHead className="font-medium text-muted-foreground">수량/사이즈</TableHead>
                <TableHead className="font-medium text-muted-foreground">업체</TableHead>
                <TableHead className="font-medium text-muted-foreground">상태</TableHead>
                <TableHead className="font-medium text-muted-foreground">비용</TableHead>
                <TableHead className="font-medium text-muted-foreground">주문일</TableHead>
                <TableHead className="font-medium text-muted-foreground">작업</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders?.map((order) => (
                <TableRow 
                  key={order.id} 
                  className="hover:bg-accent/50"
                  data-testid={`row-order-${order.id}`}
                >
                  <TableCell className="font-medium">{order.orderNumber}</TableCell>
                  <TableCell>{order.fileName}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {order.quantity.toLocaleString()}매 • {order.handkerchiefSize}cm
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {getVendorName(order.vendorId || "")}
                  </TableCell>
                  <TableCell>
                    <span 
                      className={`px-2 py-1 text-xs rounded-full border ${orderStatusColors[order.status as keyof typeof orderStatusColors]}`}
                      data-testid={`status-${order.status}`}
                    >
                      {orderStatusLabels[order.status as keyof typeof orderStatusLabels]}
                    </span>
                  </TableCell>
                  <TableCell>
                    ₩{order.estimatedCost ? parseFloat(order.estimatedCost).toLocaleString() : 0}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(order.createdAt.toString())}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button 
                        variant="ghost" 
                        size="sm"
                        className="text-primary hover:text-primary/80"
                        title="발주서 보기"
                        data-testid={`button-view-order-${order.id}`}
                      >
                        <FileText className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm"
                        className="text-blue-600 hover:text-blue-500"
                        title="수정"
                        data-testid={`button-edit-order-${order.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="sm"
                        className="text-red-600 hover:text-red-500"
                        title="삭제"
                        onClick={() => handleDelete(order.id)}
                        disabled={deleteOrderMutation.isPending}
                        data-testid={`button-delete-order-${order.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}

              {(!orders || orders.length === 0) && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    {searchQuery || statusFilter ? "검색 결과가 없습니다" : "주문이 없습니다"}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        {/* Pagination - Placeholder for now */}
        {orders && orders.length > 0 && (
          <div className="border-t border-border pt-4 mt-6">
            <div className="flex items-center justify-between">
              <div className="text-sm text-muted-foreground">
                총 {orders.length}개 주문
              </div>
              <div className="flex items-center space-x-2">
                <Button variant="outline" size="sm" disabled>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="default" size="sm">1</Button>
                <Button variant="outline" size="sm" disabled>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
