import { useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, Upload, X, Plus } from "lucide-react";
import { format } from "date-fns";
import { ko } from "date-fns/locale";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { SmartDropdown } from "./smart-dropdown";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { insertWorkLogSchema, InsertWorkLog } from "@shared/schema";

interface WorkLogFormProps {
  workLog?: any;
  onClose?: () => void;
  onSuccess?: () => void;
}

export function WorkLogForm({ workLog, onClose, onSuccess }: WorkLogFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  // Popover 상태 관리
  const [datePopovers, setDatePopovers] = useState({
    orderDate: false,
    orderPlacedDate: false,
    fabricReceived: false,
    deliveryRequest: false,
    deliveryDate: false
  });

  const form = useForm<InsertWorkLog>({
    resolver: zodResolver(insertWorkLogSchema),
    defaultValues: workLog ? {
      orderDate: workLog.orderDate ? new Date(workLog.orderDate) : new Date(),
      customerName: workLog.customerName || "",
      orderChannel: workLog.orderChannel || "",
      consultChannel: workLog.consultChannel || "",
      contactName: workLog.contactName || "",
      productSize: workLog.productSize || "",
      quantity: workLog.quantity || "",
      threadColor: workLog.threadColor || "",
      packagingMethod: workLog.packagingMethod || "",
      manufacturer: workLog.manufacturer || "",
      paymentStatus: workLog.paymentStatus || "",
      paymentAmount: workLog.paymentAmount || "",
      memo: workLog.memo || "",
      deliveryRequest: workLog.deliveryRequest ? new Date(workLog.deliveryRequest) : undefined,
      deliveryDate: workLog.deliveryDate ? new Date(workLog.deliveryDate) : undefined,
      orderPlacedDate: workLog.orderPlacedDate ? new Date(workLog.orderPlacedDate) : undefined,
      fabricReceived: workLog.fabricReceived ? new Date(workLog.fabricReceived) : undefined,
      paymentDate: workLog.paymentDate || "",
      invoiceDate: workLog.invoiceDate || "",
      fileUploaded: workLog.fileUploaded || "",
      fileNames: workLog.fileNames || [],
    } : {
      orderDate: new Date(),
      customerName: "",
      orderChannel: "",
      consultChannel: "",
      contactName: "",
      productSize: "",
      quantity: "",
      threadColor: "",
      packagingMethod: "",
      manufacturer: "",
      paymentStatus: "",
      paymentAmount: "",
      memo: "",
      fileNames: [],
    },
  });

  // 파일명 배열 관리 (watch/setValue 사용)
  const fileNameFields = form.watch("fileNames") ?? [];

  // 파일명 추가 함수
  const addFileName = () => {
    if (fileNameFields.length < 10) {
      form.setValue("fileNames", [...fileNameFields, ""]);
    }
  };

  // 파일명 제거 함수
  const removeFileName = (index: number) => {
    form.setValue("fileNames", fileNameFields.filter((_, i) => i !== index));
  };

  // 드롭다운 옵션들 가져오기
  const { data: orderChannelOptions = [] } = useQuery({
    queryKey: ["/api/dropdown-options/orderChannel"],
  });

  const { data: consultChannelOptions = [] } = useQuery({
    queryKey: ["/api/dropdown-options/consultChannel"],
  });

  const { data: productSizeOptions = [] } = useQuery({
    queryKey: ["/api/dropdown-options/productSize"],
  });

  const { data: threadColorOptions = [] } = useQuery({
    queryKey: ["/api/dropdown-options/threadColor"],
  });

  const { data: packagingOptions = [] } = useQuery({
    queryKey: ["/api/dropdown-options/packagingMethod"],
  });

  const { data: manufacturerOptions = [] } = useQuery({
    queryKey: ["/api/dropdown-options/manufacturer"],
  });

  const { data: paymentStatusOptions = [] } = useQuery({
    queryKey: ["/api/dropdown-options/paymentStatus"],
  });

  // 새 옵션 추가 mutation
  const addOptionMutation = useMutation({
    mutationFn: async (data: { category: string; value: string }) => {
      const response = await fetch(`/api/dropdown-options`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error("옵션 추가에 실패했습니다");
      return response.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ 
        queryKey: [`/api/dropdown-options/${variables.category}`] 
      });
    },
  });

  // 작업일지 저장/수정 mutation
  const saveMutation = useMutation({
    mutationFn: async (data: InsertWorkLog) => {
      const isUpdate = workLog?.id;
      const url = isUpdate ? `/api/work-logs/${workLog.id}` : "/api/work-logs";
      const method = isUpdate ? "PUT" : "POST";
      
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });
      if (!response.ok) throw new Error("작업일지 저장에 실패했습니다");
      return response.json();
    },
    onSuccess: () => {
      const isUpdate = workLog?.id;
      toast({
        title: `작업일지 ${isUpdate ? '수정' : '저장'} 완료`,
        description: `작업일지가 성공적으로 ${isUpdate ? '수정' : '저장'}되었습니다.`,
      });
      queryClient.invalidateQueries({ queryKey: ["/api/work-logs"] });
      onSuccess?.();
      onClose?.();
    },
    onError: (error: any) => {
      toast({
        title: "저장 실패",
        description: error.message || "작업일지 저장 중 오류가 발생했습니다.",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: InsertWorkLog) => {
    console.log("Form submitted with data:", data);
    console.log("Form errors:", form.formState.errors);
    saveMutation.mutate(data);
  };

  const onInvalid = (errors: any) => {
    console.log("Form validation failed:", errors);
    console.log("Form values:", form.getValues());
  };

  const handleAddOption = async (category: string, value: string) => {
    await addOptionMutation.mutateAsync({ category, value });
  };

  return (
    <Card className="w-full max-w-4xl mx-auto">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>새 작업일지 등록</CardTitle>
          {onClose && (
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="space-y-6">
          {/* 기본 정보 섹션 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 주문날짜 */}
            <div className="space-y-2">
              <Label>주문날짜 *</Label>
              <Popover open={datePopovers.orderDate} onOpenChange={(open) => setDatePopovers(prev => ({ ...prev, orderDate: open }))}>
                <PopoverTrigger asChild>
                  <Button
                    variant={"outline"}
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !form.watch("orderDate") && "text-muted-foreground"
                    )}
                    data-testid="order-date-picker"
                  >
                    <Calendar className="mr-2 h-4 w-4" />
                    {form.watch("orderDate") ? (
                      format(form.watch("orderDate"), "PPP", { locale: ko })
                    ) : (
                      <span>날짜 선택</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <CalendarComponent
                    mode="single"
                    selected={form.watch("orderDate")}
                    onSelect={(date) => {
                      form.setValue("orderDate", date!);
                      setDatePopovers(prev => ({ ...prev, orderDate: false }));
                    }}
                    initialFocus
                  />
                </PopoverContent>
              </Popover>
              {form.formState.errors.orderDate && (
                <p className="text-sm text-red-500">{form.formState.errors.orderDate.message}</p>
              )}
            </div>

            {/* 주문자 */}
            <div className="space-y-2">
              <Label>주문자 *</Label>
              <Input
                {...form.register("customerName")}
                placeholder="주문자명과 주소를 입력하세요"
                data-testid="customer-name-input"
              />
              {form.formState.errors.customerName && (
                <p className="text-sm text-red-500">{form.formState.errors.customerName.message}</p>
              )}
            </div>
          </div>

          {/* 주문 경로 정보 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 주문경로 */}
            <div className="space-y-2">
              <Label>주문경로</Label>
              <SmartDropdown
                value={form.watch("orderChannel") || ""}
                onValueChange={(value) => form.setValue("orderChannel", value)}
                options={(orderChannelOptions as any[])?.map((opt: any) => opt.value) || []}
                onAddOption={(value) => handleAddOption("orderChannel", value)}
                placeholder="주문경로 선택"
                data-testid="order-channel-dropdown"
              />
              {form.formState.errors.orderChannel && (
                <p className="text-sm text-red-500">{form.formState.errors.orderChannel.message}</p>
              )}
            </div>

            {/* 상담채널 */}
            <div className="space-y-2">
              <Label>상담채널</Label>
              <SmartDropdown
                value={form.watch("consultChannel") || ""}
                onValueChange={(value) => form.setValue("consultChannel", value)}
                options={(consultChannelOptions as any[])?.map((opt: any) => opt.value) || []}
                onAddOption={(value) => handleAddOption("consultChannel", value)}
                placeholder="상담채널 선택"
                data-testid="consult-channel-dropdown"
              />
              {form.formState.errors.consultChannel && (
                <p className="text-sm text-red-500">{form.formState.errors.consultChannel.message}</p>
              )}
            </div>

            {/* 대화명 */}
            <div className="space-y-2">
              <Label>대화명</Label>
              <Input
                {...form.register("contactName")}
                placeholder="대화명 입력"
                data-testid="contact-name-input"
              />
            </div>
          </div>

          {/* 제품 정보 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 사이즈 */}
            <div className="space-y-2">
              <Label>사이즈</Label>
              <SmartDropdown
                value={form.watch("productSize") || ""}
                onValueChange={(value) => form.setValue("productSize", value)}
                options={(productSizeOptions as any[])?.map((opt: any) => opt.value) || []}
                onAddOption={(value) => handleAddOption("productSize", value)}
                placeholder="사이즈 선택"
                data-testid="product-size-dropdown"
              />
              {form.formState.errors.productSize && (
                <p className="text-sm text-red-500">{form.formState.errors.productSize.message}</p>
              )}
            </div>

            {/* 수량 */}
            <div className="space-y-2">
              <Label>수량</Label>
              <Input
                {...form.register("quantity")}
                placeholder="예: 1,000 (각 500장)"
                data-testid="quantity-input"
              />
              {form.formState.errors.quantity && (
                <p className="text-sm text-red-500">{form.formState.errors.quantity.message}</p>
              )}
            </div>
          </div>

          {/* 제작 옵션 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 봉제실색 */}
            <div className="space-y-2">
              <Label>봉제실색</Label>
              <SmartDropdown
                value={form.watch("threadColor") || ""}
                onValueChange={(value) => form.setValue("threadColor", value)}
                options={(threadColorOptions as any[])?.map((opt: any) => opt.value) || []}
                onAddOption={(value) => handleAddOption("threadColor", value)}
                placeholder="봉제실색 선택"
                data-testid="thread-color-dropdown"
              />
            </div>

            {/* 포장방법 */}
            <div className="space-y-2">
              <Label>포장방법</Label>
              <SmartDropdown
                value={form.watch("packagingMethod") || ""}
                onValueChange={(value) => form.setValue("packagingMethod", value)}
                options={(packagingOptions as any[])?.map((opt: any) => opt.value) || []}
                onAddOption={(value) => handleAddOption("packagingMethod", value)}
                placeholder="포장방법 선택"
                data-testid="packaging-method-dropdown"
              />
            </div>

            {/* 제작업체 */}
            <div className="space-y-2">
              <Label>제작업체</Label>
              <SmartDropdown
                value={form.watch("manufacturer") || ""}
                onValueChange={(value) => form.setValue("manufacturer", value)}
                options={(manufacturerOptions as any[])?.map((opt: any) => opt.value) || []}
                onAddOption={(value) => handleAddOption("manufacturer", value)}
                placeholder="제작업체 선택"
                data-testid="manufacturer-dropdown"
              />
            </div>
          </div>

          {/* 일정 관리 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 발주일 */}
            <div className="space-y-2">
              <Label>외주업체 발주일</Label>
              <Popover open={datePopovers.orderPlacedDate} onOpenChange={(open) => setDatePopovers(prev => ({ ...prev, orderPlacedDate: open }))}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !form.watch("orderPlacedDate") && "text-muted-foreground"
                    )}
                    data-testid="order-placed-date-picker"
                  >
                    <Calendar className="mr-2 h-4 w-4" />
                    {form.watch("orderPlacedDate") ? (
                      format(form.watch("orderPlacedDate")!, "PPP", { locale: ko })
                    ) : (
                      <span>외주업체 발주일 선택</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <CalendarComponent
                    mode="single"
                    selected={form.watch("orderPlacedDate") || undefined}
                    onSelect={(date) => {
                      form.setValue("orderPlacedDate", date || undefined);
                      setDatePopovers(prev => ({ ...prev, orderPlacedDate: false }));
                    }}
                    initialFocus
                  />
                  {form.watch("orderPlacedDate") && (
                    <div className="p-2 border-t">
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => {
                          form.setValue("orderPlacedDate", undefined);
                          setDatePopovers(prev => ({ ...prev, orderPlacedDate: false }));
                        }}
                        data-testid="clear-order-placed-date"
                      >
                        선택 해제
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>

            {/* 원단수령일 */}
            <div className="space-y-2">
              <Label>원단수령일</Label>
              <Popover open={datePopovers.fabricReceived} onOpenChange={(open) => setDatePopovers(prev => ({ ...prev, fabricReceived: open }))}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !form.watch("fabricReceived") && "text-muted-foreground"
                    )}
                    data-testid="fabric-received-date-picker"
                  >
                    <Calendar className="mr-2 h-4 w-4" />
                    {form.watch("fabricReceived") ? (
                      format(form.watch("fabricReceived")!, "PPP", { locale: ko })
                    ) : (
                      <span>원단수령일 선택</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <CalendarComponent
                    mode="single"
                    selected={form.watch("fabricReceived") || undefined}
                    onSelect={(date) => {
                      form.setValue("fabricReceived", date || undefined);
                      setDatePopovers(prev => ({ ...prev, fabricReceived: false }));
                    }}
                    initialFocus
                  />
                  {form.watch("fabricReceived") && (
                    <div className="p-2 border-t">
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => {
                          form.setValue("fabricReceived", undefined);
                          setDatePopovers(prev => ({ ...prev, fabricReceived: false }));
                        }}
                        data-testid="clear-fabric-received-date"
                      >
                        선택 해제
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* 출고 관리 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 출고요청일 */}
            <div className="space-y-2">
              <Label>고객 출고 요청일</Label>
              <Popover open={datePopovers.deliveryRequest} onOpenChange={(open) => setDatePopovers(prev => ({ ...prev, deliveryRequest: open }))}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !form.watch("deliveryRequest") && "text-muted-foreground"
                    )}
                    data-testid="delivery-request-date-picker"
                  >
                    <Calendar className="mr-2 h-4 w-4" />
                    {form.watch("deliveryRequest") ? (
                      format(form.watch("deliveryRequest")!, "PPP", { locale: ko })
                    ) : (
                      <span>고객 출고 요청일 선택</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <CalendarComponent
                    mode="single"
                    selected={form.watch("deliveryRequest") || undefined}
                    onSelect={(date) => {
                      form.setValue("deliveryRequest", date || undefined);
                      setDatePopovers(prev => ({ ...prev, deliveryRequest: false }));
                    }}
                    initialFocus
                  />
                  {form.watch("deliveryRequest") && (
                    <div className="p-2 border-t">
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => {
                          form.setValue("deliveryRequest", undefined);
                          setDatePopovers(prev => ({ ...prev, deliveryRequest: false }));
                        }}
                        data-testid="clear-delivery-request-date"
                      >
                        선택 해제
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>

            {/* 출고일 */}
            <div className="space-y-2">
              <Label>출고일</Label>
              <Popover open={datePopovers.deliveryDate} onOpenChange={(open) => setDatePopovers(prev => ({ ...prev, deliveryDate: open }))}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn(
                      "w-full justify-start text-left font-normal",
                      !form.watch("deliveryDate") && "text-muted-foreground"
                    )}
                    data-testid="delivery-date-picker"
                  >
                    <Calendar className="mr-2 h-4 w-4" />
                    {form.watch("deliveryDate") ? (
                      format(form.watch("deliveryDate")!, "PPP", { locale: ko })
                    ) : (
                      <span>출고일 선택</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0">
                  <CalendarComponent
                    mode="single"
                    selected={form.watch("deliveryDate") || undefined}
                    onSelect={(date) => {
                      form.setValue("deliveryDate", date || undefined);
                      setDatePopovers(prev => ({ ...prev, deliveryDate: false }));
                    }}
                    initialFocus
                  />
                  {form.watch("deliveryDate") && (
                    <div className="p-2 border-t">
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => {
                          form.setValue("deliveryDate", undefined);
                          setDatePopovers(prev => ({ ...prev, deliveryDate: false }));
                        }}
                        data-testid="clear-delivery-date"
                      >
                        선택 해제
                      </Button>
                    </div>
                  )}
                </PopoverContent>
              </Popover>
            </div>
          </div>

          {/* 결제 정보 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 결제상태 */}
            <div className="space-y-2">
              <Label>결제상태</Label>
              <SmartDropdown
                value={form.watch("paymentStatus") || ""}
                onValueChange={(value) => form.setValue("paymentStatus", value)}
                options={(paymentStatusOptions as any[])?.map((opt: any) => opt.value) || []}
                onAddOption={(value) => handleAddOption("paymentStatus", value)}
                placeholder="결제상태 선택"
                allowCustom={false} // 결제상태는 고정 옵션만
                data-testid="payment-status-dropdown"
              />
            </div>

            {/* 결제금액 */}
            <div className="space-y-2">
              <Label>결제금액</Label>
              <Input
                value={form.watch("paymentAmount") || ""}
                onChange={(e) => {
                  const value = e.target.value.replace(/[^\d]/g, ''); // 숫자만 추출
                  const formattedValue = value ? Number(value).toLocaleString('ko-KR') : '';
                  form.setValue("paymentAmount", formattedValue);
                }}
                placeholder="예: 1,200,000"
                data-testid="payment-amount-input"
              />
            </div>
          </div>

          {/* 결제 일정 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 입금일 */}
            <div className="space-y-2">
              <Label>입금일</Label>
              <Input
                {...form.register("paymentDate")}
                placeholder="예: 2024-01-15 또는 1월 15일"
                data-testid="payment-date-input"
              />
            </div>

            {/* 발행일 */}
            <div className="space-y-2">
              <Label>발행일</Label>
              <Input
                {...form.register("invoiceDate")}
                placeholder="예: 2024-01-15 또는 1월 15일"
                data-testid="invoice-date-input"
              />
            </div>
          </div>

          {/* 파일명 관리 */}
          <div className="space-y-4">
            <div>
              <Label className="text-base font-medium">파일명</Label>
              <p className="text-sm text-gray-600 mt-1">
                고객 파일을 인쇄용으로 수정할 때 사용할 파일명을 입력하세요 (최대 10개)
              </p>
            </div>
            
            {/* 파일명 목록 */}
            <div className="space-y-3">
              {fileNameFields.map((_, index) => (
                <div key={`file-name-${index}`} className="flex gap-2 items-center">
                  <div className="flex-1">
                    <Input
                      {...form.register(`fileNames.${index}` as const)}
                      placeholder={`파일명 ${index + 1} (예: handkerchief_design_01.ai)`}
                      maxLength={100}
                      data-testid={`file-name-input-${index}`}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => removeFileName(index)}
                    data-testid={`remove-file-name-${index}`}
                    className="shrink-0"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              
              {/* 파일명 추가 버튼 */}
              {fileNameFields.length < 10 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={addFileName}
                  className="w-full"
                  data-testid="add-file-name-button"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  파일명 추가 ({fileNameFields.length}/10)
                </Button>
              )}
              
              {fileNameFields.length === 0 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={addFileName}
                  className="w-full"
                  data-testid="add-first-file-name-button"
                >
                  <Plus className="h-4 w-4 mr-2" />
                  첫 번째 파일명 추가
                </Button>
              )}
            </div>
          </div>

          {/* 파일 업로드 */}
          <div className="space-y-2">
            <Label>파일 업로드</Label>
            <div className="border-2 border-dashed border-gray-200 rounded-lg p-6 text-center hover:border-gray-300 transition-colors">
              <Upload className="mx-auto h-8 w-8 text-gray-400 mb-2" />
              <p className="text-sm text-gray-600">파일을 여기에 드래그하거나 클릭하여 업로드</p>
              <input
                type="file"
                multiple
                className="hidden"
                data-testid="file-upload"
                accept="image/*,.pdf,.ai,.eps"
              />
            </div>
          </div>

          {/* 메모 */}
          <div className="space-y-2">
            <Label>메모</Label>
            <Textarea
              {...form.register("memo")}
              placeholder="추가 메모나 특별 요청사항을 입력하세요"
              rows={3}
              data-testid="memo-textarea"
            />
          </div>

          {/* 버튼 */}
          <div className="flex justify-end gap-3 pt-4">
            {onClose && (
              <Button type="button" variant="outline" onClick={onClose}>
                취소
              </Button>
            )}
            <Button
              type="submit"
              disabled={saveMutation.isPending}
              data-testid="save-work-log"
            >
              {saveMutation.isPending ? "저장 중..." : workLog?.id ? "작업일지 수정" : "작업일지 저장"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}