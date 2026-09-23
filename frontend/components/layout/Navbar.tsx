'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Sparkles, LayoutDashboard, Home, Users, Menu, X, Lightbulb, DollarSign, Info } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth/AuthProvider';
import { signOut } from '@/lib/auth/actions';

export default function Navbar() {
    const pathname = usePathname();
    const [isOpen, setIsOpen] = useState(false);
    const { user } = useAuth();

    const avatarUrl: string | undefined = user?.user_metadata?.avatar_url;
    const displayName: string = user?.user_metadata?.full_name || user?.email || '';

    const links = [
        { href: '/', label: 'Home', icon: Home },
        { href: '/studio/setup', label: 'Studio', icon: Sparkles },
        { href: '/recommendations', label: 'Recommend', icon: Lightbulb },
        { href: '/conferences', label: 'Conferences', icon: Users },
        { href: '/pricing', label: 'Pricing', icon: DollarSign },
        { href: '/about', label: 'About', icon: Info },
        { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    ];

    return (
        <nav className="fixed top-0 left-0 right-0 z-50 px-6 py-4 flex justify-center pointer-events-none">
            <div className="glass-panel rounded-full px-6 py-3 flex items-center justify-between pointer-events-auto min-w-[320px] md:min-w-[600px] transition-all duration-300 bg-hydra-bg/80 backdrop-blur-md border border-hydra-lavender/20 shadow-2xl shadow-hydra-purple/10">

                {/* Logo */}
                <Link href="/" className="flex items-center gap-2 mr-8 group">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-hydra-purple to-hydra-lavender flex items-center justify-center text-hydra-bg font-bold text-lg shadow-lg group-hover:shadow-hydra-purple/50 transition-all">
                        K
                    </div>
                    <span className="font-bold text-lg tracking-tight text-white block uppercase">Kraper</span>
                </Link>

                {/* Desktop Links */}
                <div className="hidden md:flex items-center gap-1">
                    {links.map((link) => {
                        const isActive = pathname === link.href || (link.href !== '/' && pathname.startsWith(link.href));
                        const Icon = link.icon;

                        return (
                            <Link key={link.href} href={link.href} className="relative">
                                {isActive && (
                                    <motion.div
                                        layoutId="navbar-pill"
                                        className="absolute inset-0 bg-hydra-purple/10 border border-hydra-purple/30 rounded-full"
                                        transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                                    />
                                )}
                                <span className={`relative px-4 py-2 rounded-full text-xs font-bold uppercase transition-colors flex items-center gap-2 ${isActive ? 'text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}>
                                    <Icon className="w-4 h-4 text-hydra-lavender" />
                                    {link.label}
                                </span>
                            </Link>
                        );
                    })}
                </div>

                {/* User Profile / Login */}
                <div className="hidden md:flex items-center gap-4 ml-4 pl-4 border-l border-white/10">
                    {user ? (
                        <>
                            <Link href="/profile" className="flex items-center gap-2 group" title={user.email ?? undefined}>
                                {avatarUrl ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="w-8 h-8 rounded-full border border-hydra-lavender/30" />
                                ) : (
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-hydra-purple to-hydra-lavender flex items-center justify-center text-hydra-bg font-bold text-sm">
                                        {displayName.charAt(0).toUpperCase()}
                                    </div>
                                )}
                                <span className="text-xs font-semibold text-gray-300 group-hover:text-white max-w-[120px] truncate">
                                    {displayName}
                                </span>
                            </Link>
                            <form action={signOut}>
                                <Button type="submit" size="sm" variant="ghost" className="rounded-full px-3 h-8 text-xs text-gray-400 hover:text-white">
                                    Sign out
                                </Button>
                            </form>
                        </>
                    ) : (
                        <Link href="/login">
                            <Button size="sm" className="rounded-full px-4 h-8 text-xs font-semibold bg-white text-black hover:bg-gray-200">
                                Login
                            </Button>
                        </Link>
                    )}
                </div>

                {/* Mobile Menu Toggle */}
                <div className="md:hidden">
                    <Button variant="ghost" size="icon" onClick={() => setIsOpen(!isOpen)}>
                        {isOpen ? <X /> : <Menu />}
                    </Button>
                </div>
            </div>

            {/* Mobile Menu */}
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0, y: -20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    className="absolute top-20 left-6 right-6 bg-[#0B0C15] border border-white/10 rounded-2xl p-4 shadow-2xl md:hidden pointer-events-auto"
                >
                    <div className="flex flex-col gap-2">
                        {links.map((link) => {
                            const Icon = link.icon;
                            return (
                                <Link
                                    key={link.href}
                                    href={link.href}
                                    onClick={() => setIsOpen(false)}
                                    className="px-4 py-3 rounded-xl hover:bg-white/5 flex items-center gap-3 text-gray-300 hover:text-white transition-colors"
                                >
                                    <Icon className="w-5 h-5" />
                                    {link.label}
                                </Link>
                            )
                        })}
                        {user ? (
                            <>
                                <Link
                                    href="/profile"
                                    onClick={() => setIsOpen(false)}
                                    className="px-4 py-3 rounded-xl hover:bg-white/5 flex items-center gap-3 text-gray-300 hover:text-white transition-colors"
                                >
                                    {avatarUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="w-5 h-5 rounded-full" />
                                    ) : (
                                        <div className="w-5 h-5 rounded-full bg-gradient-to-br from-hydra-purple to-hydra-lavender" />
                                    )}
                                    <span className="truncate">{displayName}</span>
                                </Link>
                                <form action={signOut} className="w-full">
                                    <Button type="submit" className="w-full bg-white text-black">Sign out</Button>
                                </form>
                            </>
                        ) : (
                            <Link href="/login" onClick={() => setIsOpen(false)} className="w-full">
                                <Button className="w-full bg-white text-black">Login</Button>
                            </Link>
                        )}
                    </div>
                </motion.div>
            )}
        </nav>
    );
}

