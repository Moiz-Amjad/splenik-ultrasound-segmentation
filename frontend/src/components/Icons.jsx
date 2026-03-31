import React from "react";

const IconBase = ({ children, size = 20, className, ...rest }) => (
    <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
        {...rest}
    >
        {children}
    </svg>
);

export const IconLayers = (props) => (
    <IconBase {...props}>
        <path d="M12 2 3 7l9 5 9-5-9-5Z" />
        <path d="M3 12l9 5 9-5" />
        <path d="M3 17l9 5 9-5" />
    </IconBase>
);

export const IconArrowLeft = (props) => (
    <IconBase {...props}>
        <path d="M5 12h14" />
        <path d="m12 19-7-7 7-7" />
    </IconBase>
);

export const IconBrush = (props) => (
    <IconBase {...props}>
        <path d="M9 10h.01" />
        <path d="M15.5 2.5a2.121 2.121 0 1 1 3 3L11 13l-4 1 1-4Z" />
        <path d="m11 13-1 4" />
        <path d="M10 17a2 2 0 1 1-4 0c0-.7.2-1.4.6-2" />
    </IconBase>
);

export const IconBot = (props) => (
    <IconBase {...props}>
        <rect x="3" y="11" width="18" height="10" rx="2" />
        <path d="M12 11V7" />
        <path d="M9 7h6" />
        <circle cx="8" cy="16" r="1" />
        <circle cx="16" cy="16" r="1" />
    </IconBase>
);

export const IconEye = (props) => (
    <IconBase {...props}>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="2.5" />
    </IconBase>
);

export const IconEyeOff = (props) => (
    <IconBase {...props}>
        <path d="M3 3l18 18" />
        <path d="M10.6 10.6a2.5 2.5 0 0 1 3.2 3.2" />
        <path d="M9.5 5.2A8.8 8.8 0 0 1 12 5c6.5 0 10 7 10 7a15.6 15.6 0 0 1-3.3 4.2" />
        <path d="M6.7 6.7C3.7 8.5 2 12 2 12a15.8 15.8 0 0 0 6.2 5.6" />
    </IconBase>
);

export const IconSave = (props) => (
    <IconBase {...props}>
        <path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9l3 3v13a2 2 0 0 1-2 2Z" />
        <path d="M7 3v5h8" />
        <path d="M9 16h6" />
        <path d="M9 12h6" />
    </IconBase>
);

export const IconSquarePen = (props) => (
    <IconBase {...props}>
        <path d="M12 20H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h5" />
        <path d="m18.5 2.5 3 3-9 9L9 12l9.5-9.5Z" />
        <path d="m13 16 3 3" />
    </IconBase>
);

export const IconTrash = (props) => (
    <IconBase {...props}>
        <path d="M4 7h16" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
        <path d="M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12" />
        <path d="M9 7V4h6v3" />
    </IconBase>
);

export const IconEraser = (props) => (
    <IconBase {...props}>
        <path d="m3 17 6-6 8 8H9Z" />
        <path d="M12 8l6 6" />
        <path d="M16 4l4 4" />
    </IconBase>
);

export const IconPen = (props) => (
    <IconBase {...props}>
        <path d="M18.4 2.6a2.1 2.1 0 0 1 3 3L7 20l-4 1 1-4Z" />
        <path d="m15 5 3 3" />
    </IconBase>
);

export const IconCheck = (props) => (
    <IconBase {...props}>
        <circle cx="12" cy="12" r="10" />
        <path d="m9 12 2 2 4-4" />
    </IconBase>
);

export const IconCircleCheck = IconCheck;

export const IconPencil = (props) => (
    <IconBase {...props}>
        <path d="m18.4 2.6 3 3-12 12L5 17l1.4-4.4Z" />
        <path d="m15 5 3 3" />
        <path d="M6 18h5" />
    </IconBase>
);

export const IconX = (props) => (
    <IconBase {...props}>
        <path d="M18 6 6 18" />
        <path d="m6 6 12 12" />
    </IconBase>
);

export const IconCpu = (props) => (
    <IconBase {...props}>
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <rect x="9" y="9" width="6" height="6" rx="1" />
        <path d="M9 2v3" />
        <path d="M15 2v3" />
        <path d="M9 19v3" />
        <path d="M15 19v3" />
        <path d="M2 9h3" />
        <path d="M2 15h3" />
        <path d="M19 9h3" />
        <path d="M19 15h3" />
    </IconBase>
);

export const IconMonitor = (props) => (
    <IconBase {...props}>
        <rect x="3" y="4" width="18" height="13" rx="2" />
        <path d="M8 21h8" />
        <path d="M12 17v4" />
    </IconBase>
);

export const IconZap = (props) => (
    <IconBase {...props}>
        <path d="M13 2 4 14h7l-1 8 9-12h-7Z" />
    </IconBase>
);

export const IconCloudDownload = (props) => (
    <IconBase {...props}>
        <path d="M8 17l4 4 4-4" />
        <path d="M12 12v9" />
        <path d="M20 16.6A4.6 4.6 0 0 0 18 8h-1.3A6 6 0 0 0 6 9.5 5 5 0 0 0 8 19h2" />
    </IconBase>
);

export const IconRefresh = (props) => (
    <IconBase {...props}>
        <path d="M3 11a8 8 0 0 1 13.657-5.657L19 8" />
        <path d="M3 11V6" />
        <path d="M21 13a8 8 0 0 1-13.657 5.657L5 16" />
        <path d="M21 13v5" />
    </IconBase>
);

export const IconLayersAlt = IconLayers;
