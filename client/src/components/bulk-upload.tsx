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
  status: 'pending' | 'uploading' | 'completed' | 'error';
}

export function BulkUpload() {
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [batches, setBatches] = useState<UploadBatch[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [totalProgress, setTotalProgress] = useState(0);
  const [currentBatch, setCurrentBatch] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFolderSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    const mdFiles = files.filter(file => 
      file.name.toLowerCase().endsWith('.md') || 
      file.type.startsWith('image/')
    );
    
    setSelectedFiles(mdFiles);
    
    // 10개씩 배치로 나누기
    const newBatches: UploadBatch[] = [];
    for (let i = 0; i < mdFiles.length; i += 10) {
      newBatches.push({
        files: mdFiles.slice(i, i + 10),
        status: 'pending'
      });
    }
    setBatches(newBatches);
    
    toast({
      title: "파일 선택 완료",
      description: `${mdFiles.length}개 파일을 ${newBatches.length}개 배치로 나누었습니다.`
    });
  };

  const uploadBatch = async (batch: UploadBatch, batchIndex: number): Promise<FileUploadResult[]> => {
    const formData = new FormData();
    batch.files.forEach(file => {
      formData.append('files', file);
    });

    const response = await fetch('/api/upload/bulk', {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      throw new Error(`업로드 실패: ${response.statusText}`);
    }

    const result = await response.json();
    return result.results || [];
  };

  const startUpload = async () => {
    if (batches.length === 0) return;

    setIsUploading(true);
    setCurrentBatch(0);
    setTotalProgress(0);

    try {
      for (let i = 0; i < batches.length; i++) {
        setBatches(prev => prev.map((batch, idx) => 
          idx === i ? { ...batch, status: 'uploading' } : batch
        ));
        setCurrentBatch(i + 1);

        try {
          const results = await uploadBatch(batches[i], i);
          
          setBatches(prev => prev.map((batch, idx) => 
            idx === i ? { ...batch, status: 'completed', results } : batch
          ));

          const progress = ((i + 1) / batches.length) * 100;
          setTotalProgress(progress);

          // 각 배치 사이에 1초 대기 (서버 부하 방지)
          if (i < batches.length - 1) {
            await new Promise(resolve => setTimeout(resolve, 1000));
          }
        } catch (error) {
          setBatches(prev => prev.map((batch, idx) => 
            idx === i ? { ...batch, status: 'error' } : batch
          ));
          console.error(`배치 ${i + 1} 업로드 실패:`, error);
        }
      }

      toast({
        title: "업로드 완료!",
        description: `총 ${selectedFiles.length}개 파일 업로드가 완료되었습니다.`
      });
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

  const getStatusIcon = (status: UploadBatch['status']) => {
    switch (status) {
      case 'pending':
        return <FileText className="h-4 w-4 text-gray-400" />;
      case 'uploading':
        return <Upload className="h-4 w-4 text-blue-500 animate-pulse" />;
      case 'completed':
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
    }
  };

  const getStatusText = (status: UploadBatch['status']) => {
    switch (status) {
      case 'pending':
        return '대기 중';
      case 'uploading':
        return '업로드 중...';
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

          {batches.length > 0 && !isUploading && (
            <Button 
              onClick={startUpload} 
              size="lg" 
              className="w-full"
              data-testid="button-start-upload"
            >
              <Upload className="h-4 w-4 mr-2" />
              업로드 시작 ({batches.length}개 배치)
            </Button>
          )}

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
                  className="flex items-center justify-between p-2 rounded border"
                  data-testid={`batch-status-${index}`}
                >
                  <div className="flex items-center gap-2">
                    {getStatusIcon(batch.status)}
                    <span className="text-sm">
                      배치 {index + 1} ({batch.files.length}개 파일)
                    </span>
                  </div>
                  <span className="text-xs text-gray-500">
                    {getStatusText(batch.status)}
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