// src/screens/LoginScreen.js
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  PermissionsAndroid,
  Platform,
  KeyboardAvoidingView,
  ScrollView,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { useMass } from '../context/MassContext';
import { validateLoginForm, validateRegisterForm } from '../utils/validators';
import { COLORS, GRADIENTS, SHADOWS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { MassLogo } from '../components/MassLogo';
import { GradientView, PrimaryButton } from '../components/ui';

export const LoginScreen = ({ onLoginSuccess }) => {
  const { state, loginUser, registerUser } = useMass();
  const [tab, setTab] = useState('login'); // 'login' | 'register'
  const [regStep, setRegStep] = useState(1); // 1 | 2

  // Formulario Login
  const [telefono, setTelefono] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Formulario Registro
  const [regNombre, setRegNombre] = useState('');
  const [regTelefono, setRegTelefono] = useState('');
  const [regDni, setRegDni] = useState('');
  const [regDireccion, setRegDireccion] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [errors, setErrors] = useState({});

  const requestAndroidGpsPermission = async () => {
    if (Platform.OS === 'android') {
      try {
        await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
          {
            title: 'Ubicación',
            message:
              'MassExpress usa tu ubicación para mostrarte la Tienda Mass más cercana.',
            buttonPositive: 'Permitir',
            buttonNegative: 'Ahora no',
          }
        );
      } catch (e) {}
    }
  };

  const handleSignIn = async () => {
    const validation = validateLoginForm({ telefono, password });
    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }
    const cleanPhone = telefono.trim();
    const existingUser = state.users?.find(u => u.telefono === cleanPhone);
    if (!existingUser) {
      setErrors({
        telefono: 'No existe una cuenta con este celular. Regístrate en "Crear cuenta".',
      });
      return;
    }
    if (existingUser.password && existingUser.password !== password) {
      setErrors({
        password: 'La contraseña ingresada es incorrecta.',
      });
      return;
    }
    setErrors({});
    await requestAndroidGpsPermission();
    loginUser({ telefono: cleanPhone }, password);
    onLoginSuccess();
  };

  const handleQuickDemoFill = (demoPhone, demoPass = '123456') => {
    setTab('login');
    setTelefono(demoPhone);
    setPassword(demoPass);
    setErrors({});
  };

  const handleNextRegStep = () => {
    const { errors: allErrs } = validateRegisterForm({
      nombre: regNombre,
      telefono: regTelefono,
      dni: regDni,
      direccion: 'Dirección temporal válida',
      password: 'temp',
      confirmPassword: 'temp',
    });
    const step1Errors = {};
    if (allErrs.nombre) step1Errors.nombre = allErrs.nombre;
    if (allErrs.telefono) step1Errors.telefono = allErrs.telefono;
    if (allErrs.dni) step1Errors.dni = allErrs.dni;

    const cleanRegPhone = regTelefono.trim();
    if (!step1Errors.telefono && state.users?.some(u => u.telefono === cleanRegPhone)) {
      step1Errors.telefono = 'Este número ya está registrado. Inicia sesión.';
    }

    if (Object.keys(step1Errors).length > 0) {
      setErrors(step1Errors);
      return;
    }

    setErrors({});
    setRegStep(2);
  };

  const handleRegister = async () => {
    const validation = validateRegisterForm({
      nombre: regNombre,
      telefono: regTelefono,
      dni: regDni,
      direccion: regDireccion,
      password: regPassword,
      confirmPassword: regConfirmPassword,
    });

    const cleanRegPhone = regTelefono.trim();
    const phoneExists = state.users?.some(u => u.telefono === cleanRegPhone);

    if (!validation.isValid || phoneExists) {
      const nextErrors = {
        ...validation.errors,
        ...(phoneExists ? { telefono: 'Este número ya está registrado. Inicia sesión.' } : {}),
      };
      setErrors(nextErrors);
      if (nextErrors.nombre || nextErrors.telefono || nextErrors.dni) {
        setRegStep(1);
      }
      return;
    }

    setErrors({});
    await requestAndroidGpsPermission();
    registerUser({
      nombre: regNombre.trim(),
      telefono: cleanRegPhone,
      dni: regDni.trim(),
      direccion: regDireccion.trim(),
      password: regPassword,
    });
    onLoginSuccess();
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss} accessible={false}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}>
        {/* Cabecera Tiendas Mass */}
        <GradientView colors={GRADIENTS.hero} style={styles.brandHero}>
          <MassLogo size="lg" />
          <Text style={styles.heroSubtitle}>Precios bajos cerca de ti</Text>
        </GradientView>

        {/* Tarjeta de Formulario con Pestañas Login / Registro */}
        <View style={styles.formSheet}>
          <View style={styles.tabBar}>
            <TouchableOpacity
              style={[styles.tabButton, tab === 'login' && [styles.tabButtonActive, SHADOWS.card]]}
              onPress={() => {
                setTab('login');
                setRegStep(1);
                setErrors({});
              }}>
              <Text style={[styles.tabButtonText, tab === 'login' && styles.tabButtonTextActive]}>
                Iniciar sesión
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabButton, tab === 'register' && [styles.tabButtonActive, SHADOWS.card]]}
              onPress={() => {
                setTab('register');
                setRegStep(1);
                setErrors({});
              }}>
              <Text
                style={[styles.tabButtonText, tab === 'register' && styles.tabButtonTextActive]}>
                Crear cuenta
              </Text>
            </TouchableOpacity>
          </View>

          {tab === 'login' ? (
            /* Vista de Inicio de Sesión */
            <View>
              <Text style={styles.formTitle}>Bienvenido</Text>
              <Text style={styles.formSubtitle}>
                Ingresa con tu número de celular y contraseña.
              </Text>

              {/* Input Teléfono */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Número de celular</Text>
                <View style={[styles.inputWrapper, errors.telefono && styles.inputErrorBorder]}>
                  <MassIcon name="phone" size={18} color={COLORS.textSecondary} />
                  <TextInput
                    style={styles.input}
                    value={telefono}
                    onChangeText={setTelefono}
                    keyboardType="phone-pad"
                    maxLength={9}
                    placeholder="987654321"
                    placeholderTextColor={COLORS.textMuted}
                  />
                </View>
                {errors.telefono && (
                  <View style={styles.errorRow}>
                    <MassIcon name="alert-circle" size={13} color={COLORS.massRed} />
                    <Text style={styles.errorText}>{errors.telefono}</Text>
                  </View>
                )}
              </View>

              {/* Input Contraseña */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Contraseña</Text>
                <View style={[styles.inputWrapper, errors.password && styles.inputErrorBorder]}>
                  <MassIcon name="lock" size={18} color={COLORS.textSecondary} />
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    placeholder="Ingresa tu contraseña"
                    placeholderTextColor={COLORS.textMuted}
                  />
                  <TouchableOpacity
                    onPress={() => setShowPassword(prev => !prev)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <MassIcon
                      name={showPassword ? 'eye-off' : 'eye'}
                      size={18}
                      color={COLORS.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
                {errors.password && (
                  <View style={styles.errorRow}>
                    <MassIcon name="alert-circle" size={13} color={COLORS.massRed} />
                    <Text style={styles.errorText}>{errors.password}</Text>
                  </View>
                )}
              </View>

              <PrimaryButton
                label="Iniciar sesión"
                variant="yellow"
                onPress={handleSignIn}
                style={{ marginTop: 14 }}
              />

              {/* Accesos rápidos por perfil */}
              <View style={styles.demoBox}>
                <Text style={styles.demoTitle}>Ingresar rápido como:</Text>
                <View style={styles.demoPillsRow}>
                  <TouchableOpacity
                    style={styles.demoPill}
                    onPress={() => handleQuickDemoFill('987654321')}>
                    <MassIcon name="user" size={13} color={COLORS.massBlue} />
                    <Text style={styles.demoPillText}>Cliente</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.demoPill}
                    onPress={() => handleQuickDemoFill('999111222')}>
                    <MassIcon name="clipboard" size={13} color={COLORS.massBlue} />
                    <Text style={styles.demoPillText}>Operario</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.demoPill}
                    onPress={() => handleQuickDemoFill('999333444')}>
                    <MassIcon name="bar-chart" size={13} color={COLORS.massBlue} />
                    <Text style={styles.demoPillText}>Encargado</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : (
            /* Vista de Registro en 2 Pasos */
            <View>
              <Text style={styles.formTitle}>Crear cuenta</Text>
              <Text style={styles.formSubtitle}>
                {regStep === 1
                  ? 'Paso 1 de 2 • Tus datos'
                  : 'Paso 2 de 2 • Dirección y clave'}
              </Text>

              <View style={styles.stepProgressRow}>
                <View style={[styles.stepProgressBar, styles.stepProgressBarActive]} />
                <View
                  style={[
                    styles.stepProgressBar,
                    regStep === 2 && styles.stepProgressBarActive,
                  ]}
                />
              </View>

              {regStep === 1 ? (
                <View>
                  {/* Nombre y Apellidos */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Nombre completo</Text>
                    <View style={[styles.inputWrapper, errors.nombre && styles.inputErrorBorder]}>
                      <MassIcon name="user" size={18} color={COLORS.textSecondary} />
                      <TextInput
                        style={styles.input}
                        value={regNombre}
                        onChangeText={setRegNombre}
                        placeholder="Ej. Juan Carlos Pérez Rojas"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                    {errors.nombre && (
                      <View style={styles.errorRow}>
                        <MassIcon name="alert-circle" size={13} color={COLORS.massRed} />
                        <Text style={styles.errorText}>{errors.nombre}</Text>
                      </View>
                    )}
                  </View>

                  {/* Celular */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Celular (9 dígitos)</Text>
                    <View style={[styles.inputWrapper, errors.telefono && styles.inputErrorBorder]}>
                      <MassIcon name="phone" size={18} color={COLORS.textSecondary} />
                      <TextInput
                        style={styles.input}
                        value={regTelefono}
                        onChangeText={setRegTelefono}
                        keyboardType="phone-pad"
                        maxLength={9}
                        placeholder="912345678"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                    {errors.telefono && (
                      <View style={styles.errorRow}>
                        <MassIcon name="alert-circle" size={13} color={COLORS.massRed} />
                        <Text style={styles.errorText}>{errors.telefono}</Text>
                      </View>
                    )}
                  </View>

                  {/* DNI */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>DNI (8 dígitos)</Text>
                    <View style={[styles.inputWrapper, errors.dni && styles.inputErrorBorder]}>
                      <MassIcon name="id-card" size={18} color={COLORS.textSecondary} />
                      <TextInput
                        style={styles.input}
                        value={regDni}
                        onChangeText={setRegDni}
                        keyboardType="numeric"
                        maxLength={8}
                        placeholder="71234567"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                    {errors.dni && (
                      <View style={styles.errorRow}>
                        <MassIcon name="alert-circle" size={13} color={COLORS.massRed} />
                        <Text style={styles.errorText}>{errors.dni}</Text>
                      </View>
                    )}
                  </View>

                  <PrimaryButton
                    label="Continuar"
                    icon="chevron-right"
                    variant="yellow"
                    onPress={handleNextRegStep}
                    style={{ marginTop: 12 }}
                  />
                </View>
              ) : (
                <View>
                  {/* Dirección */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Dirección y referencia</Text>
                    <View style={[styles.inputWrapper, errors.direccion && styles.inputErrorBorder]}>
                      <MassIcon name="map-pin" size={18} color={COLORS.textSecondary} />
                      <TextInput
                        style={styles.input}
                        value={regDireccion}
                        onChangeText={setRegDireccion}
                        placeholder="Ej. Jr. Los Sauces 340, Urb. Santa Elena"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                    {errors.direccion && (
                      <View style={styles.errorRow}>
                        <MassIcon name="alert-circle" size={13} color={COLORS.massRed} />
                        <Text style={styles.errorText}>{errors.direccion}</Text>
                      </View>
                    )}
                  </View>

                  {/* Contraseña */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Contraseña</Text>
                    <View style={[styles.inputWrapper, errors.password && styles.inputErrorBorder]}>
                      <MassIcon name="lock" size={18} color={COLORS.textSecondary} />
                      <TextInput
                        style={styles.input}
                        value={regPassword}
                        onChangeText={setRegPassword}
                        secureTextEntry={!showRegPassword}
                        placeholder="Mínimo 4 caracteres"
                        placeholderTextColor={COLORS.textMuted}
                      />
                      <TouchableOpacity
                        onPress={() => setShowRegPassword(prev => !prev)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                        <MassIcon
                          name={showRegPassword ? 'eye-off' : 'eye'}
                          size={18}
                          color={COLORS.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                    {errors.password && (
                      <View style={styles.errorRow}>
                        <MassIcon name="alert-circle" size={13} color={COLORS.massRed} />
                        <Text style={styles.errorText}>{errors.password}</Text>
                      </View>
                    )}
                  </View>

                  {/* Confirmar Contraseña */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Confirmar contraseña</Text>
                    <View style={[styles.inputWrapper, errors.confirmPassword && styles.inputErrorBorder]}>
                      <MassIcon name="lock" size={18} color={COLORS.textSecondary} />
                      <TextInput
                        style={styles.input}
                        value={regConfirmPassword}
                        onChangeText={setRegConfirmPassword}
                        secureTextEntry={!showRegPassword}
                        placeholder="Repite tu contraseña"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>
                    {errors.confirmPassword && (
                      <View style={styles.errorRow}>
                        <MassIcon name="alert-circle" size={13} color={COLORS.massRed} />
                        <Text style={styles.errorText}>{errors.confirmPassword}</Text>
                      </View>
                    )}
                  </View>

                  <View style={styles.regActionsRow}>
                    <TouchableOpacity
                      style={styles.backStepBtn}
                      onPress={() => {
                        setRegStep(1);
                        setErrors({});
                      }}>
                      <Text style={styles.backStepBtnText}>Atrás</Text>
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                      <PrimaryButton
                        label="Crear cuenta"
                        icon="check-circle"
                        variant="yellow"
                        onPress={handleRegister}
                      />
                    </View>
                  </View>
                </View>
              )}
            </View>
          )}

          <Text style={styles.legalFooter}>
            Tiendas Mass Perú • Grupo Intercorp
          </Text>
        </View>
      </ScrollView>
      </TouchableWithoutFeedback>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.massBlue,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  brandHero: {
    paddingTop: 26,
    paddingBottom: 30,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  heroSubtitle: {
    fontSize: 13,
    fontWeight: '500',
    color: '#E2E8F0',
    textAlign: 'center',
    marginTop: 10,
  },
  formSheet: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -12,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 4,
    marginBottom: 20,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 9,
  },
  tabButtonActive: {
    backgroundColor: '#FFFFFF',
  },
  tabButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  tabButtonTextActive: {
    color: COLORS.massBlue,
    fontWeight: '700',
  },
  formTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  formSubtitle: {
    fontSize: 13,
    fontWeight: '400',
    color: COLORS.textSecondary,
    marginTop: 4,
    marginBottom: 16,
  },
  stepProgressRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 18,
  },
  stepProgressBar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.border,
  },
  stepProgressBarActive: {
    backgroundColor: COLORS.massBlue,
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
    gap: 10,
  },
  inputErrorBorder: {
    borderColor: COLORS.massRed,
    backgroundColor: '#FFF5F5',
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 5,
  },
  errorText: {
    fontSize: 12,
    color: COLORS.massRed,
    fontWeight: '500',
  },
  regActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  backStepBtn: {
    height: 52,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backStepBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  legalFooter: {
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 20,
    fontWeight: '500',
  },
  demoBox: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  demoTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  demoPillsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  demoPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: COLORS.massBlueLight,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  demoPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.massBlue,
  },
});
