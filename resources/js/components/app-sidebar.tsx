import { Link } from '@inertiajs/react';
import { FileText, LayoutGrid, MapIcon, ShieldCheck } from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { NavFooter } from '@/components/nav-footer';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import { dashboard } from '@/routes';
import { credits, privacy, terms } from '@/routes/legal';
import type { NavItem } from '@/types';
import { t } from '@/lib/i18n';

const mainNavItems = (): NavItem[] => [
    {
        title: t('Profile'),
        href: dashboard(),
        icon: LayoutGrid,
    },
];

const footerNavItems = (): NavItem[] => [
    {
        title: t('Privacy notice'),
        href: privacy(),
        icon: ShieldCheck,
    },
    {
        title: t('Terms'),
        href: terms(),
        icon: FileText,
    },
    {
        title: t('Credits'),
        href: credits(),
        icon: MapIcon,
    },
];

export function AppSidebar() {
    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href={dashboard()} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                <NavMain items={mainNavItems()} />
            </SidebarContent>

            <SidebarFooter>
                <NavFooter items={footerNavItems()} className="mt-auto" />
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
