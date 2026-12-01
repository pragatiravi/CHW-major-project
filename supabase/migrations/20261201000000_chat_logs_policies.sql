-- Ensure authenticated users can store and read their own persisted AI chat logs
CREATE POLICY "Users can view their own chat logs" ON public.chat_logs
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own chat logs" ON public.chat_logs
  FOR INSERT WITH CHECK (user_id IS NULL OR auth.uid() = user_id);

CREATE POLICY "Admins and supervisors can audit red-flag chat logs" ON public.chat_logs
  FOR SELECT USING (current_user_role() IN ('admin', 'supervisor', 'doctor'));
