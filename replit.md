# Handkerchief Order Management System

## Overview

This is a full-stack web application for managing handkerchief orders. The system is designed for a Korean textile business that handles custom handkerchief printing orders with specific size requirements (50cm or 60cm). It provides comprehensive order management functionality including vendor management, cost tracking, status monitoring, and detailed order calculations for fabric requirements.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **UI Library**: Shadcn/ui components built on Radix UI primitives
- **Styling**: Tailwind CSS with custom design tokens and Korean font support (Noto Sans KR)
- **State Management**: TanStack Query (React Query) for server state management
- **Routing**: Wouter for lightweight client-side routing
- **Form Handling**: React Hook Form with Zod validation
- **Build Tool**: Vite with custom configuration for multi-environment support

### Backend Architecture
- **Runtime**: Node.js with Express.js framework
- **Language**: TypeScript with ES modules
- **API Design**: RESTful API with structured error handling and request logging
- **Development Setup**: Hot reload with Vite integration in development mode
- **Storage Interface**: Abstracted storage layer with in-memory implementation for development

### Data Storage Solutions
- **ORM**: Drizzle ORM for type-safe database operations
- **Database**: PostgreSQL (configured but currently using in-memory storage)
- **Cloud Provider**: Neon Database (serverless PostgreSQL)
- **Schema Management**: Drizzle Kit for migrations and schema management
- **Validation**: Zod schemas for runtime type validation and form validation

### Key Business Logic
- **Order Calculations**: Automatic calculation of repeat count, fabric length, and yard quantity based on handkerchief size and quantity
- **Status Management**: Order lifecycle tracking (pending, processing, production, completed, urgent)
- **Cost Tracking**: Both estimated and actual cost management
- **Search & Filtering**: Full-text search and status-based filtering for orders

### External Dependencies
- **Database**: Neon PostgreSQL serverless database
- **Session Management**: PostgreSQL-based session storage with connect-pg-simple
- **UI Components**: Comprehensive Radix UI component library
- **Development Tools**: Replit-specific plugins for development environment integration
- **Font Services**: Google Fonts for Korean typography support

### Architecture Decisions
- **Monorepo Structure**: Client, server, and shared code in a single repository with proper TypeScript path mapping
- **Type Safety**: End-to-end TypeScript with shared schemas between frontend and backend
- **Component Architecture**: Modular UI components with consistent design system
- **API Layer**: Clean separation between business logic and data access through storage interface
- **Responsive Design**: Mobile-first approach with Tailwind responsive utilities
- **Internationalization Ready**: Korean language support with proper font loading and text handling