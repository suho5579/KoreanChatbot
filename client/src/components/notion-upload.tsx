import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Upload, FileText, X, AlertCircle } from "lucide-react";

interface NotionUploadProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function NotionUpload({ onClose, onSuccess }: NotionUploadProps) {
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string>("");

  // 드래그 앤 드롭 핸들러
  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
      setError("");
    }
  }, []);

  // 파일 선택 핸들러
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      setError("");
    }
  };

  // 파일 검증
  const validateFile = (file: File): string | null => {
    const allowedTypes = [
      'text/csv',
      'application/json',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];
    
    if (!allowedTypes.includes(file.type)) {
      return "지원되는 파일 형식: CSV, JSON, Excel (.xlsx, .xls)";
    }
    
    if (file.size > 10 * 1024 * 1024) { // 10MB
      return "파일 크기는 10MB를 초과할 수 없습니다";
    }
    
    return null;
  };

  // 파일 업로드 및 처리
  const handleUpload = async () => {
    if (!file) return;
    
    const validationError = validateFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    
    setUploading(true);
    setProgress(0);
    setError("");
    
    try {
      // 시뮬레이트된 업로드 진행률
      for (let i = 0; i <= 100; i += 10) {
        setProgress(i);
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      
      // TODO: 실제 파일 업로드 및 파싱 로직 구현
      console.log("업로드할 파일:", file.name);
      
      onSuccess();
    } catch (err) {
      setError("파일 업로드 중 오류가 발생했습니다");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-2xl font-bold text-gray-900">노션 자료 업로드</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          data-testid="close-upload-modal"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-lg">업로드 가능한 파일 형식</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 text-sm text-gray-600">
            <div>• CSV 파일 (.csv)</div>
            <div>• JSON 파일 (.json)</div>
            <div>• Excel 파일 (.xlsx, .xls)</div>
            <div>• 최대 크기: 10MB</div>
          </div>
        </CardContent>
      </Card>

      {/* 파일 업로드 영역 */}
      <div
        className={`relative border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
          dragActive
            ? "border-blue-400 bg-blue-50"
            : "border-gray-300 hover:border-gray-400"
        }`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        data-testid="file-drop-zone"
      >
        <input
          type="file"
          accept=".csv,.json,.xlsx,.xls"
          onChange={handleFileSelect}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          data-testid="file-input"
        />
        
        <Upload className="mx-auto h-12 w-12 text-gray-400 mb-4" />
        
        {file ? (
          <div className="space-y-2">
            <div className="flex items-center justify-center gap-2">
              <FileText className="h-5 w-5 text-blue-600" />
              <span className="font-medium text-gray-900">{file.name}</span>
            </div>
            <p className="text-sm text-gray-500">
              크기: {(file.size / 1024 / 1024).toFixed(2)}MB
            </p>
          </div>
        ) : (
          <div>
            <p className="text-lg font-medium text-gray-900 mb-2">
              파일을 드래그하거나 클릭하여 선택하세요
            </p>
            <p className="text-sm text-gray-500">
              노션에서 내보낸 CSV, JSON, Excel 파일을 업로드하세요
            </p>
          </div>
        )}
      </div>

      {/* 에러 메시지 */}
      {error && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2">
          <AlertCircle className="h-5 w-5 text-red-600" />
          <span className="text-sm text-red-700">{error}</span>
        </div>
      )}

      {/* 업로드 진행률 */}
      {uploading && (
        <div className="mt-6 space-y-2">
          <div className="flex justify-between text-sm">
            <span>업로드 진행률</span>
            <span>{progress}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* 액션 버튼 */}
      <div className="flex justify-end gap-3 mt-6">
        <Button
          variant="outline"
          onClick={onClose}
          disabled={uploading}
          data-testid="cancel-upload"
        >
          취소
        </Button>
        <Button
          onClick={handleUpload}
          disabled={!file || uploading}
          className="bg-green-600 hover:bg-green-700"
          data-testid="start-upload"
        >
          {uploading ? "업로드 중..." : "업로드 시작"}
        </Button>
      </div>
    </div>
  );
}