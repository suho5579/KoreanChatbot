import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { orderStatusLabels, orderStatusColors, type Order } from "@shared/schema";

interface OrderStats {
  pending: number;
  processing: number;
  production: number;
  completed: number;
  urgent: number;
  totalEstimatedCost: number;
  totalActualCost: number;
  savings: number;
}

export default function OrderSummary() {
  const { data: stats } = useQuery<OrderStats>({
    queryKey: ["/api/orders/stats/summary"]
  });

  const { data: recentOrders } = useQuery<Order[]>({
    queryKey: ["/api/orders"],
    select: (data) => data?.slice(0, 3) || []
  });

  const statusItems = [
    { key: "pending" as const, color: "bg-blue-500" },
    { key: "processing" as const, color: "bg-orange-500" },
    { key: "production" as const, color: "bg-purple-500" },
    { key: "completed" as const, color: "bg-green-500" },
  ];

  return (
    <>
      {/* Quick Stats */}
      <Card className="shadow-sm" data-testid="card-order-stats">
        <CardContent className="p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">주문 현황</h3>
          <div className="space-y-4">
            {statusItems.map(({ key, color }) => (
              <div key={key} className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <div className={`w-3 h-3 ${color} rounded-full`}></div>
                  <span className="text-sm text-muted-foreground">
                    {orderStatusLabels[key]}
                  </span>
                </div>
                <span className="font-semibold" data-testid={`text-count-${key}`}>
                  {stats?.[key] || 0}건
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Recent Orders */}
      <Card className="shadow-sm" data-testid="card-recent-orders">
        <CardContent className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-foreground">최근 주문</h3>
            <Button variant="ghost" size="sm" className="text-primary hover:text-primary/80">
              전체보기 <ArrowRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
          
          <div className="space-y-3">
            {recentOrders?.map((order) => (
              <div 
                key={order.id} 
                className="flex items-center justify-between p-3 bg-accent rounded-lg"
                data-testid={`card-recent-order-${order.id}`}
              >
                <div className="flex-1">
                  <div className="font-medium text-sm">{order.fileName}</div>
                  <div className="text-xs text-muted-foreground">
                    {order.quantity.toLocaleString()}매 • {order.handkerchiefSize}cm
                  </div>
                </div>
                <span 
                  className={`px-2 py-1 text-xs rounded-full border ${orderStatusColors[order.status as keyof typeof orderStatusColors]}`}
                  data-testid={`status-${order.status}`}
                >
                  {orderStatusLabels[order.status as keyof typeof orderStatusLabels]}
                </span>
              </div>
            ))}

            {(!recentOrders || recentOrders.length === 0) && (
              <div className="text-center py-4 text-muted-foreground text-sm">
                최근 주문이 없습니다
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Cost Analysis */}
      <Card className="shadow-sm" data-testid="card-cost-analysis">
        <CardContent className="p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">비용 분석</h3>
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">이번 달 예상 비용</span>
              <span className="font-medium" data-testid="text-estimated-cost">
                ₩{stats?.totalEstimatedCost.toLocaleString() || 0}
              </span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">실제 비용</span>
              <span className="font-medium" data-testid="text-actual-cost">
                ₩{stats?.totalActualCost.toLocaleString() || 0}
              </span>
            </div>
            <div className="border-t border-border pt-2">
              <div className="flex justify-between text-sm">
                <span className="text-green-600 font-medium">절약 금액</span>
                <span className="text-green-600 font-medium" data-testid="text-savings">
                  ₩{stats?.savings.toLocaleString() || 0}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
