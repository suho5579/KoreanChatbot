import { useState, useEffect } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Input } from "@/components/ui/input";

interface SmartDropdownProps {
  value: string;
  onValueChange: (value: string) => void;
  options: string[];
  onAddOption?: (newOption: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  allowCustom?: boolean; // 새 옵션 추가 허용 여부
}

export function SmartDropdown({
  value,
  onValueChange,
  options,
  onAddOption,
  placeholder = "선택하세요",
  className,
  disabled = false,
  allowCustom = true,
}: SmartDropdownProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [customValue, setCustomValue] = useState("");

  // 검색 필터링
  const filteredOptions = options.filter(option =>
    option.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // 검색 결과가 없고, 새 옵션 추가가 가능한 경우 커스텀 입력 표시
  const showAddOption = allowCustom && searchQuery && filteredOptions.length === 0;

  const handleSelect = (selectedValue: string) => {
    onValueChange(selectedValue);
    setOpen(false);
    setSearchQuery("");
  };

  const handleAddCustom = () => {
    if (customValue.trim() && onAddOption) {
      onAddOption(customValue.trim());
      onValueChange(customValue.trim());
      setCustomValue("");
      setShowCustomInput(false);
      setOpen(false);
    }
  };

  const handleAddFromSearch = () => {
    if (searchQuery.trim() && onAddOption) {
      onAddOption(searchQuery.trim());
      onValueChange(searchQuery.trim());
      setSearchQuery("");
      setOpen(false);
    }
  };

  return (
    <div className={className}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between"
            disabled={disabled}
            data-testid="smart-dropdown-trigger"
          >
            {value || placeholder}
            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[200px] p-0" align="start">
          <Command>
            <CommandInput 
              placeholder="검색 또는 새 항목 추가..."
              value={searchQuery}
              onValueChange={setSearchQuery}
              data-testid="smart-dropdown-search"
            />
            <CommandList>
              <CommandEmpty>
                {allowCustom ? (
                  <div className="p-2">
                    <div className="text-sm text-muted-foreground mb-2">
                      검색 결과가 없습니다
                    </div>
                    {showAddOption && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full justify-start"
                        onClick={handleAddFromSearch}
                        data-testid="add-from-search"
                      >
                        <Plus className="mr-2 h-4 w-4" />
                        "{searchQuery}" 추가하기
                      </Button>
                    )}
                  </div>
                ) : (
                  "검색 결과가 없습니다"
                )}
              </CommandEmpty>
              
              {filteredOptions.length > 0 && (
                <CommandGroup>
                  {filteredOptions.map((option) => (
                    <CommandItem
                      key={option}
                      value={option}
                      onSelect={() => handleSelect(option)}
                      data-testid={`option-${option}`}
                    >
                      <Check
                        className={cn(
                          "mr-2 h-4 w-4",
                          value === option ? "opacity-100" : "opacity-0"
                        )}
                      />
                      {option}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}

              {/* 직접 추가 버튼 */}
              {allowCustom && !showCustomInput && (
                <CommandGroup>
                  <CommandItem
                    onSelect={() => setShowCustomInput(true)}
                    data-testid="add-custom-option"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    새 항목 직접 입력...
                  </CommandItem>
                </CommandGroup>
              )}

              {/* 커스텀 입력 필드 */}
              {showCustomInput && (
                <CommandGroup>
                  <div className="p-2 space-y-2">
                    <Input
                      placeholder="새 항목을 입력하세요"
                      value={customValue}
                      onChange={(e) => setCustomValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCustom();
                        } else if (e.key === "Escape") {
                          setShowCustomInput(false);
                          setCustomValue("");
                        }
                      }}
                      data-testid="custom-input"
                      autoFocus
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        onClick={handleAddCustom}
                        disabled={!customValue.trim()}
                        data-testid="save-custom"
                      >
                        추가
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setShowCustomInput(false);
                          setCustomValue("");
                        }}
                        data-testid="cancel-custom"
                      >
                        취소
                      </Button>
                    </div>
                  </div>
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}