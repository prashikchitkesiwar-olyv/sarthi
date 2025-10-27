import React, { useState, useCallback, useRef } from 'react';
import { UploadIcon, FileIcon } from './icons';

interface FileUploadProps {
    onFileSelect: (file: File) => void;
    isLoading: boolean;
    loadingMessage: string;
    progress: number;
    elapsedTime: number;
    clearGlobalError: () => void;
}

const DonutChart: React.FC<{ progress: number }> = ({ progress }) => {
    const radius = 28;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (progress / 100) * circumference;

    return (
        <div className="relative w-16 h-16 flex-shrink-0">
            <svg className="w-full h-full" viewBox="0 0 64 64">
                <circle
                    className="stroke-gray-200"
                    strokeWidth="8"
                    fill="transparent"
                    r={radius}
                    cx="32"
                    cy="32"
                />
                <circle
                    className="stroke-[#87c71A] transform -rotate-90 origin-center transition-all duration-500 ease-linear"
                    strokeWidth="8"
                    strokeDasharray={circumference}
                    strokeDashoffset={offset}
                    strokeLinecap="round"
                    fill="transparent"
                    r={radius}
                    cx="32"
                    cy="32"
                />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-[#87c71A]">
                {Math.round(progress)}%
            </span>
        </div>
    );
};


export const FileUpload: React.FC<FileUploadProps> = ({ onFileSelect, isLoading, loadingMessage, progress, elapsedTime, clearGlobalError }) => {
    const [file, setFile] = useState<File | null>(null);
    const [error, setError] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const formatTime = (seconds: number) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const validateAndSetFile = (selectedFile: File | undefined) => {
        clearGlobalError();
        setError(null);
        if (selectedFile) {
            if (selectedFile.type === 'application/pdf' || selectedFile.name.toLowerCase().endsWith('.pdf')) {
                setFile(selectedFile);
                onFileSelect(selectedFile); // Immediately trigger analysis
            } else {
                setError("Please upload a valid .pdf file.");
                setFile(null);
            }
        }
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        validateAndSetFile(event.target.files?.[0]);
    };
    
    const handleLabelClick = () => {
        if (!isLoading) {
            fileInputRef.current?.click();
        }
    };

    return (
        <div className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-sm border-t border-gray-200 p-4 z-20">
            <div className="max-w-4xl mx-auto">
                <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    className="hidden"
                    accept=".pdf,application/pdf"
                    id="file-upload"
                    disabled={isLoading}
                />
                
                <div className="flex items-center justify-center gap-4">
                     {isLoading ? (
                        <div className="flex items-center justify-center text-gray-800 font-semibold text-lg w-full">
                            <DonutChart progress={progress} />
                            <div className="ml-4 text-left flex-grow">
                                <span className="font-bold text-base">{loadingMessage}</span>
                                <p className="text-sm text-gray-500 font-normal">Time elapsed: {formatTime(elapsedTime)}</p>
                            </div>
                        </div>
                    ) : (
                        <button
                            onClick={handleLabelClick}
                            className="flex-grow flex items-center justify-center gap-3 bg-[#87c71A] hover:bg-[#76b017] text-white font-bold py-3 px-6 rounded-lg transition-colors duration-300 focus:outline-none focus:ring-2 focus:ring-[#87c71A] focus:ring-opacity-50 text-lg"
                        >
                            <UploadIcon className="w-6 h-6" />
                            <span>Upload CIBIL Report</span>
                        </button>
                    )}
                </div>
                 {error && (
                     <p className="text-red-600 text-sm text-center mt-2">{error}</p>
                 )}
            </div>
        </div>
    );
};