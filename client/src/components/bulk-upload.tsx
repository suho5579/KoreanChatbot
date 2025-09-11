import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Upload, FileText, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';

interface FileUploadResult {
  success: boolean;
  file?: {
    id: string;
    originalName: string;
    size: number;
  };
  filename?: string;
  error?: string;
}

interface UploadBatch {
  files: File[];
  results?: FileUploadResult[];
  status: 'pending' | 'uploading' | 'completed' | 'error' | 'retry';
  retryCount?: number;
  errorMessage?: string;
  validFiles?: number; // 유효한 파일 수
}

export function BulkUpload() {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [batches, setBatches] = useState<UploadBatch[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [totalProgress, setTotalProgress] = useState(0);
  const [currentBatch, setCurrentBatch] = useState(0);
  const [failedBatches, setFailedBatches] = useState<number[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  
  // 파일 사전 검증
  const validateFile = (file: File): { valid: boolean; error?: string } => {
    // 파일 크기 검증 (50MB)
    if (file.size > 50 * 1024 * 1024) {
      return {
        valid: false,
        error: `파일이 너무 큽니다 (${(file.size / 1024 / 1024).toFixed(2)}MB > 50MB)`
      };
    }
    
    // 파일 형식 검증
    const validExtensions = ['.md', '.jpg', '.jpeg', '.png', '.gif', '.webp'];
    const ext = '.' + file.name.toLowerCase().split('.').pop();
    if (!validExtensions.includes(ext)) {
      return {
        valid: false,
        error: `지원하지 않는 파일 형식: ${ext}`
      };
    }
    
    return { valid: true };
  };

  const handleFolderSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const allFiles = files.filter(file => 
      file.name.toLowerCase().endsWith('.md') || 
      file.type.startsWith('image/')
    );
    
    // 파일 사전 검증
    const validFiles: File[] = [];
    const invalidFiles: Array<{file: File, error: string}> = [];
    
    allFiles.forEach(file => {
      const validation = validateFile(file);
      if (validation.valid) {
        validFiles.push(file);
      } else {
        invalidFiles.push({ file, error: validation.error! });
      }
    });
    
    setSelectedFiles(validFiles);
    
    // 5개씩 배치로 나누기 (안정성 향상)
    const newBatches: UploadBatch[] = [];
    for (let i = 0; i < validFiles.length; i += 5) {
      const batchFiles = validFiles.slice(i, i + 5);
      newBatches.push({
        files: batchFiles,
        status: 'pending',
        retryCount: 0,
        validFiles: batchFiles.length
      });
    }
    setBatches(newBatches);
    setFailedBatches([]);
    
    // 사용자에게 결과 알리기
    let description = `${validFiles.length}개 유효 파일을 ${newBatches.length}개 배치로 나누었습니다.`;
    if (invalidFiles.length > 0) {
      description += ` ${invalidFiles.length}개 파일은 건너뛰었습니다 (크기/형식 문제).`;
    }
    
    toast({
      title: invalidFiles.length > 0 ? "파일 선택 완료 (일부 제외)" : "파일 선택 완료",
      description,
      variant: invalidFiles.length > 0 ? "destructive" : "default"
    });
  };

  const uploadBatchWithRetry = async (
    batch: UploadBatch, 
    batchIndex: number, 
    maxRetries: number = 3
  ): Promise<FileUploadResult[]> => {
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const formData = new FormData();
        batch.files.forEach(file => {
          formData.append('files', file);
        });

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 120000); // 2분 타임아웃

        const response = await fetch('/api/upload/bulk', {
          method: 'POST',
          body: formData,
          signal: controller.signal
        });
        
        clearTimeout(timeoutId);

        if (!response.ok) {
          const errorText = await response.text().catch(() => response.statusText);
          throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        const result = await response.json();
        return result.results || [];
      } catch (error) {
        lastError = error as Error;
        console.error(`배치 ${batchIndex + 1} 업로드 시도 ${attempt + 1} 실패:`, error);
        
        // 마지막 시도가 아니면 대기 후 재시도
        if (attempt < maxRetries) {
          const delay = Math.min(1000 * Math.pow(2, attempt), 8000); // 지수 백오프 (최대 8초)
          await new Promise(resolve => setTimeout(resolve, delay));
          
          // 재시도 상태 업데이트
          setBatches(prev => prev.map((b, idx) => 
            idx === batchIndex ? { ...b, status: 'retry', retryCount: attempt + 1 } : b
          ));
        }
      }
    }
    
    throw lastError || new Error('알 수 없는 오류');
  };

  const startUpload = async () => {
    if (batches.length === 0) return;

    setIsUploading(true);
    setCurrentBatch(0);
    setTotalProgress(0);
    const newFailedBatches: number[] = [];

    try {
      for (let i = 0; i < batches.length; i++) {
        setBatches(prev => prev.map((batch, idx) => 
          idx === i ? { ...batch, status: 'uploading', retryCount: 0 } : batch
        ));
        setCurrentBatch(i + 1);

        try {
          const results = await uploadBatchWithRetry(batches[i], i);
          
          setBatches(prev => prev.map((batch, idx) => 
            idx === i ? { ...batch, status: 'completed', results } : batch
          ));

          const progress = ((i + 1) / batches.length) * 100;
          setTotalProgress(progress);

          // 각 배치 사이에 500ms 대기 (서버 부하 방지)
          if (i < batches.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 500));
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : '알 수 없는 오류';
          setBatches(prev => prev.map((batch, idx) => 
            idx === i ? { ...batch, status: 'error', errorMessage } : batch
          ));
          newFailedBatches.push(i);
          console.error(`배치 ${i + 1} 업로드 최종 실패:`, error);
        }
      }
      
      setFailedBatches(newFailedBatches);

      const completedCount = batches.length - newFailedBatches.length;
      const totalFiles = batches.reduce((sum, batch) => sum + (batch.validFiles || batch.files.length), 0);
      
      if (newFailedBatches.length === 0) {
        toast({
          title: "업로드 완료!",
          description: `총 ${totalFiles}개 파일 업로드가 완료되었습니다.`
        });
      } else {
        toast({
          title: "업로드 부분 완료",
          description: `${completedCount}/${batches.length}개 배치 완료. ${newFailedBatches.length}개 배치 실패.`,
          variant: "destructive"
        });
      }
    } catch (error) {
      toast({
        title: "업로드 오류",
        description: "파일 업로드 중 오류가 발생했습니다.",
        variant: "destructive"
      });
    } finally {
      setIsUploading(false);
    }
  };
  
  // 실패한 배치만 재시도
  const retryFailedBatches = async () => {
    if (failedBatches.length === 0) return;
    
    setIsUploading(true);
    const remainingFailedBatches: number[] = [];
    
    for (const batchIndex of failedBatches) {
      setBatches(prev => prev.map((batch, idx) => 
        idx === batchIndex ? { ...batch, status: 'uploading', retryCount: 0 } : batch
      ));
      
      try {
        const results = await uploadBatchWithRetry(batches[batchIndex], batchIndex);
        setBatches(prev => prev.map((batch, idx) => 
          idx === batchIndex ? { ...batch, status: 'completed', results } : batch
        ));
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : '알 수 없는 오류';
        setBatches(prev => prev.map((batch, idx) => 
          idx === batchIndex ? { ...batch, status: 'error', errorMessage } : batch
        ));
        remainingFailedBatches.push(batchIndex);
      }
      
      // 각 재시도 사이에 대기
      if (batchIndex !== failedBatches[failedBatches.length - 1]) {
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    }
    
    setFailedBatches(remainingFailedBatches);
    setIsUploading(false);
    
    if (remainingFailedBatches.length === 0) {
      toast({
        title: "재시도 성공!",
        description: "모든 실패 배치가 성공적으로 업로드되었습니다."
      });
    } else {
      toast({
        title: "일부 배치 여전히 실패",
        description: `${remainingFailedBatches.length}개 배치가 여전히 실패하였습니다.`,
        variant: "destructive"
      });
    }
  };

  const getStatusIcon = (status: UploadBatch['status']) => {
    switch (status) {
      case 'pending':
        return <FileText className="h-4 w-4 text-gray-400" />;
      case 'uploading':
        return <Upload className="h-4 w-4 text-blue-500 animate-pulse" />;
      case 'retry':
        return <Upload className="h-4 w-4 text-orange-500 animate-pulse" />;
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
    }
  };

  const getStatusText = (batch: UploadBatch) => {
    switch (batch.status) {
      case 'pending':
        return '대기 중';
      case 'uploading':
        return '업로드 중...';
      case 'retry':
        return `재시도 중... (${batch.retryCount}/3)`;
      case 'completed':
        return '완료';
      case 'error':
        return '오류';
    }
  };

  const completedBatches = batches.filter(b => b.status === 'completed').length;
  const totalSuccessfulFiles = batches
    .filter(b => b.results)
    .reduce((sum, b) => sum + (b.results?.filter(r => r.success).length || 0), 0);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-5 w-5" />
            대량 파일 업로드
          </CardTitle>
          <CardDescription>
            폴더를 선택하면 자동으로 10개씩 나누어 업로드합니다.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <input
              ref={fileInputRef}
              type="file"
              {...({ webkitdirectory: "" } as any)}
              multiple
              onChange={handleFolderSelect}
              className="hidden"
              data-testid="input-folder-select"
            />
            <Button 
              onClick={() => fileInputRef.current?.click()}
              variant="outline" 
              size="lg"
              disabled={isUploading}
              data-testid="button-select-folder"
            >
              <Upload className="h-4 w-4 mr-2" />
              폴더 선택
            </Button>
          </div>

          {selectedFiles.length > 0 && (
            <Alert>
              <FileText className="h-4 w-4" />
              <AlertDescription>
                {selectedFiles.length}개 파일 선택됨 (MD/이미지 파일만) → {batches.length}개 배치로 분할
              </AlertDescription>
            </Alert>
          )}

          <div className="flex gap-2">
            {batches.length > 0 && !isUploading && (
              <Button 
                onClick={startUpload} 
                size="lg" 
                className="flex-1"
                data-testid="button-start-upload"
              >
                <Upload className="h-4 w-4 mr-2" />
                업로드 시작 ({batches.length}개 배치)
              </Button>
            )}
            {failedBatches.length > 0 && !isUploading && (
              <Button 
                onClick={retryFailedBatches} 
                size="lg" 
                variant="outline"
                data-testid="button-retry-failed"
              >
                <AlertCircle className="h-4 w-4 mr-2" />
                실패 배치 재시도 ({failedBatches.length}개)
              </Button>
            )}
          </div>

          {isUploading && (
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span>전체 진행률</span>
                <span>{Math.round(totalProgress)}%</span>
              </div>
              <Progress value={totalProgress} className="w-full" data-testid="progress-total" />
              <div className="text-sm text-gray-600">
                배치 {currentBatch}/{batches.length} 처리 중... 
                (완료: {totalSuccessfulFiles}개 파일)
              </div>
              {failedBatches.length > 0 && (
                <div className="text-sm text-red-600">
                  실패한 배치: {failedBatches.length}개
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {batches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>배치 상태</CardTitle>
            <CardDescription>
              {completedBatches}/{batches.length} 배치 완료
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {batches.map((batch, index) => (
                <div 
                  key={index} 
                  className={`flex items-center justify-between p-2 rounded border ${
                    batch.status === 'error' ? 'border-red-200 bg-red-50' : 
                    batch.status === 'completed' ? 'border-green-200 bg-green-50' :
                    batch.status === 'retry' ? 'border-orange-200 bg-orange-50' : ''
                  }`}
                  data-testid={`batch-status-${index}`}
                >
                  <div className="flex items-center gap-2">
                    {getStatusIcon(batch.status)}
                    <div className="text-sm">
                      <div>배치 {index + 1} ({batch.validFiles || batch.files.length}개 파일)</div>
                      {batch.status === 'error' && batch.errorMessage && (
                        <div className="text-xs text-red-600 mt-1">
                          오류: {batch.errorMessage.length > 50 ? batch.errorMessage.substring(0, 50) + '...' : batch.errorMessage}
                        </div>
                      )}
                      {batch.results && batch.results.some(r => !r.success) && (
                        <div className="text-xs text-orange-600 mt-1">
                          실패: {batch.results.filter(r => !r.success).length}/{batch.results.length}개 파일
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="text-xs text-gray-500">
                    {getStatusText(batch)}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}