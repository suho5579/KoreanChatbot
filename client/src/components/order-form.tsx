import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { insertWorkLogSchema, type Vendor } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Save, FileText, RotateCcw, CheckCircle } from "lucide-react";
import { z } from "zod";

const formSchema = insertWorkLogSchema.extend({
  handkerchiefSize: z.coerce.number().refine(val => val === 50 || val === 60, {
    message: "손수건 사이즈는 50cm 또는 60cm여야 합니다"
  }),
  quantity: z.coerce.number().min(1, "수량은 1개 이상이어야 합니다"),
  estimatedCost: z.coerce.string().optional(),
  actualCost: z.coerce.string().optional(),
});

type FormData = z.infer<typeof formSchema>;

interface OrderFormProps {
  onOrderCreated?: () => void;
}

export default function OrderForm({ onOrderCreated }: OrderFormProps) {
  const [calculations, setCalculations] = useState({
    repeatCount: 0,
    fabricLength: 0,
    yardQuantity: 0
  });

  const { toast } = useToast();
  const queryClient = useQueryClient();

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      fileName: "",
      quantity: 0,
      handkerchiefSize: 50,
      vendorId: "",
      estimatedCost: "",
      actualCost: "",
      status: "pending"
    }
  });

  const { data: vendors } = useQuery<Vendor[]>({
    queryKey: ["/api/vendors"]
  });

  const createOrderMutation = useMutation({
    mutationFn: async (data: FormData) => {
      const response = await apiRequest("POST", "/api/orders", data);
      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "주문이 성공적으로 생성되었습니다",
        description: "새로운 주문이 시스템에 등록되었습니다.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/orders/stats/summary"] });
      form.reset();
      onOrderCreated?.();
    },
    onError: (error: any) => {
      toast({
        title: "주문 생성 실패",
        description: error.message || "주문 생성 중 오류가 발생했습니다.",
        variant: "destructive",
      });
    }
  });

  const calculateOrderDetails = (quantity: number, handkerchiefSize: number) => {
    let repeatCount: number;
    let fabricLength: number;
    
    if (handkerchiefSize === 50) {
      repeatCount = Math.ceil(quantity / 6); // 6장 per repeat
      fabricLength = repeatCount * 104; // 104cm per repeat
    } else if (handkerchiefSize === 60) {
      repeatCount = Math.ceil(quantity / 4); // 4장 per repeat
      fabricLength = repeatCount * 124; // 124cm per repeat
    } else {
      return { repeatCount: 0, fabricLength: 0, yardQuantity: 0 };
    }
    
    const yardQuantity = parseFloat((fabricLength / 90).toFixed(1)); // 1 yard = 90cm
    
    return { repeatCount, fabricLength, yardQuantity };
  };

  useEffect(() => {
    const subscription = form.watch((value) => {
      if (value.quantity && value.handkerchiefSize) {
        const calc = calculateOrderDetails(value.quantity, value.handkerchiefSize);
        setCalculations(calc);
      }
    });
    return () => subscription.unsubscribe();
  }, [form]);

  const onSubmit = (data: FormData) => {
    createOrderMutation.mutate(data);
  };

  return (
    <Card className="shadow-sm" data-testid="card-order-form">
      <CardContent className="p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold text-foreground">새 주문 등록</h2>
          <span className="text-sm text-muted-foreground">자동 주문번호 생성</span>
        </div>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Basic Info */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="fileName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>파일명</FormLabel>
                    <FormControl>
                      <Input 
                        placeholder="예: 김철수_손수건" 
                        {...field}
                        data-testid="input-filename"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="quantity"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>주문 수량</FormLabel>
                    <FormControl>
                      <Input 
                        type="number" 
                        placeholder="수량 입력 (예: 120)" 
                        {...field}
                        data-testid="input-quantity"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Handkerchief Size Selection */}
            <FormField
              control={form.control}
              name="handkerchiefSize"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>손수건 사이즈</FormLabel>
                  <FormControl>
                    <RadioGroup
                      onValueChange={(value) => field.onChange(parseInt(value))}
                      value={field.value?.toString()}
                      className="grid grid-cols-1 md:grid-cols-2 gap-3"
                      data-testid="radiogroup-size"
                    >
                      <div className="relative">
                        <RadioGroupItem value="50" id="size-50" className="sr-only peer" />
                        <Label 
                          htmlFor="size-50" 
                          className="flex items-center justify-between p-4 border-2 border-border rounded-lg cursor-pointer hover:bg-accent peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5"
                        >
                          <div>
                            <div className="font-medium">50cm × 50cm</div>
                            <div className="text-sm text-muted-foreground">리핏 6장 / 104cm</div>
                          </div>
                          <div className="text-primary opacity-0 peer-data-[state=checked]:opacity-100">
                            <CheckCircle className="h-5 w-5" />
                          </div>
                        </Label>
                      </div>
                      <div className="relative">
                        <RadioGroupItem value="60" id="size-60" className="sr-only peer" />
                        <Label 
                          htmlFor="size-60" 
                          className="flex items-center justify-between p-4 border-2 border-border rounded-lg cursor-pointer hover:bg-accent peer-data-[state=checked]:border-primary peer-data-[state=checked]:bg-primary/5"
                        >
                          <div>
                            <div className="font-medium">60cm × 60cm</div>
                            <div className="text-sm text-muted-foreground">리핏 4장 / 124cm</div>
                          </div>
                          <div className="text-primary opacity-0 peer-data-[state=checked]:opacity-100">
                            <CheckCircle className="h-5 w-5" />
                          </div>
                        </Label>
                      </div>
                    </RadioGroup>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Auto Calculation Results */}
            <div className="bg-muted rounded-lg p-4" data-testid="calculations-display">
              <h3 className="font-medium text-foreground mb-3">자동 계산 결과</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">리핏 수량:</span>
                  <span className="font-medium" data-testid="text-repeat-count">{calculations.repeatCount}장</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">원단 길이:</span>
                  <span className="font-medium" data-testid="text-fabric-length">{calculations.fabricLength}cm</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">야드 수량:</span>
                  <span className="font-medium" data-testid="text-yard-quantity">{calculations.yardQuantity}야드</span>
                </div>
              </div>
            </div>

            {/* Vendor Selection */}
            <FormField
              control={form.control}
              name="vendorId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>외주업체 선택</FormLabel>
                  <Select onValueChange={field.onChange} value={field.value || ""}>
                    <FormControl>
                      <SelectTrigger data-testid="select-vendor">
                        <SelectValue placeholder="외주업체를 선택하세요" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {vendors?.map((vendor) => (
                        <SelectItem key={vendor.id} value={vendor.id}>
                          {vendor.name} ({vendor.phone})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Cost Estimation */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="estimatedCost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>예상 비용 (원)</FormLabel>
                    <FormControl>
                      <Input 
                        type="text" 
                        placeholder="예상 비용 입력 (예: 150000)" 
                        {...field}
                        data-testid="input-estimated-cost"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="actualCost"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>실제 비용 (원)</FormLabel>
                    <FormControl>
                      <Input 
                        type="text" 
                        placeholder="실제 지불 비용 입력" 
                        {...field}
                        data-testid="input-actual-cost"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-4">
              <Button 
                type="submit"
                className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
                disabled={createOrderMutation.isPending}
                data-testid="button-save-order"
              >
                <Save className="h-4 w-4 mr-2" />
                {createOrderMutation.isPending ? "저장 중..." : "주문 저장"}
              </Button>
              <Button 
                type="button"
                variant="secondary"
                className="flex-1"
                data-testid="button-generate-order"
              >
                <FileText className="h-4 w-4 mr-2" />
                발주서 생성
              </Button>
              <Button 
                type="button"
                variant="outline"
                onClick={() => form.reset()}
                data-testid="button-reset-form"
              >
                <RotateCcw className="h-4 w-4 mr-2" />
                초기화
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
