import { useState } from "react";
import OrderForm from "@/components/order-form";
import OrderSummary from "@/components/order-summary"; 
import OrderTable from "@/components/order-table";
import { Button } from "@/components/ui/button";
import { Plus, User } from "lucide-react";

export default function Home() {
  const [showOrderForm, setShowOrderForm] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-card border-b border-border shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 bg-primary rounded flex items-center justify-center">
                  <div className="w-4 h-4 bg-primary-foreground rounded-sm"></div>
                </div>
                <h1 className="text-xl font-bold text-foreground">손수건 주문 관리</h1>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <Button 
                onClick={() => setShowOrderForm(!showOrderForm)}
                className="bg-primary text-primary-foreground hover:bg-primary/90"
                data-testid="button-new-order"
              >
                <Plus className="h-4 w-4 mr-2" />
                새 주문
              </Button>
              <div className="flex items-center space-x-2 text-muted-foreground">
                <User className="h-5 w-5" />
                <span className="text-sm">관리자</span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column - Order Form */}
          <div className="lg:col-span-2 space-y-6">
            {showOrderForm && (
              <OrderForm onOrderCreated={() => setShowOrderForm(false)} />
            )}
          </div>

          {/* Right Column - Order Summary */}
          <div className="space-y-6">
            <OrderSummary />
          </div>
        </div>

        {/* Order Table */}
        <div className="mt-8">
          <OrderTable />
        </div>
      </div>
    </div>
  );
}
